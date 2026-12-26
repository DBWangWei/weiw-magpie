// Invoked by the local companion. A key travels only over the child process pipe.
import AppKit
import Security

private struct Reply: Encodable {
    let status: String
    var key: String? = nil
    var remembered: Bool? = nil

    static func result(_ code: OSStatus) -> Reply {
        switch code {
        case errSecSuccess: return Reply(status: "ok")
        case errSecItemNotFound: return Reply(status: "missing")
        case errSecUserCanceled: return Reply(status: "cancelled")
        case errSecAuthFailed, errSecInteractionNotAllowed, errSecInteractionRequired:
            return Reply(status: "denied")
        default: return Reply(status: "error")
        }
    }
}

private func acceptable(_ key: String) -> Bool {
    (1...4096).contains(key.utf8.count) && key.utf8.allSatisfy { (33...126).contains($0) }
}

// The local login keychain supports standalone executables. Restrict lookups
// and updates to the user's default keychain, excluding the system search list.
private struct Credential {
    let keychain: SecKeychain
    private let identity: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "weiw-magpie.doubao",
        kSecAttrAccount as String: "DOUBAO_SPEECH_API_KEY",
        kSecAttrSynchronizable as String: false
    ]

    private var query: [String: Any] {
        var attributes = identity
        attributes[kSecMatchSearchList as String] = [keychain]
        return attributes
    }

    func fetch(metadataOnly: Bool) -> Reply {
        var attributes = query
        attributes[kSecMatchLimit as String] = kSecMatchLimitOne
        attributes[(metadataOnly ? kSecReturnAttributes : kSecReturnData) as String] = true
        var result: CFTypeRef?
        let code = SecItemCopyMatching(attributes as CFDictionary, &result)
        guard code == errSecSuccess else { return .result(code) }
        if metadataOnly { return Reply(status: "ok", remembered: true) }
        guard let data = result as? Data,
              let key = String(data: data, encoding: .utf8), acceptable(key)
        else { return Reply(status: "error") }
        return Reply(status: "ok", key: key, remembered: true)
    }

    func save(_ key: String) -> Reply {
        let data = Data(key.utf8)
        var attributes = identity
        attributes[kSecUseKeychain as String] = keychain
        attributes[kSecAttrLabel as String] = "Magpie · Doubao Speech"
        attributes[kSecValueData as String] = data
        var code = SecItemAdd(attributes as CFDictionary, nil)
        if code == errSecDuplicateItem {
            // Preserve the previous secret if the update is denied or fails.
            code = SecItemUpdate(query as CFDictionary, [kSecValueData: data] as CFDictionary)
        }
        guard code == errSecSuccess else { return .result(code) }
        return Reply(status: "ok", key: key, remembered: true)
    }

    func remove() -> Reply {
        let code = SecItemDelete(query as CFDictionary)
        return .result(code == errSecItemNotFound ? errSecSuccess : code)
    }
}

@MainActor
private func makeAlert(title: String, text: String) -> NSAlert {
    let alert = NSAlert()
    alert.alertStyle = .informational
    alert.window.level = .floating
    alert.window.collectionBehavior = [.moveToActiveSpace, .fullScreenAuxiliary]
    alert.messageText = title
    alert.informativeText = text
    if #available(macOS 11, *) {
        alert.icon = NSImage(systemSymbolName: "key.fill", accessibilityDescription: "Doubao account")
    }
    return alert
}

@MainActor
private final class KeyEditor: NSObject, NSTextFieldDelegate {
    let alert = makeAlert(title: "Magpie · Doubao API key",
        text: "Enter your Volcengine speech API key. Uncheck Remember to use it only until this local server stops. Any previously saved key will stay unchanged.")
    let field = NSSecureTextField()
    let remember = NSButton(checkboxWithTitle: "Remember in macOS Keychain", target: nil, action: nil)
    private let hint = NSTextField(labelWithString: "Use a single key without spaces or line breaks.")

    override init() {
        super.init()
        field.placeholderString = "Speech API key"
        field.setAccessibilityLabel("Doubao speech API key")
        field.delegate = self
        field.isAutomaticTextCompletionEnabled = false
        remember.state = .on
        remember.target = self
        remember.action = #selector(update)
        hint.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        hint.textColor = .secondaryLabelColor
        let stack = NSStackView(views: [field, hint, remember])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 8
        stack.widthAnchor.constraint(equalToConstant: 338).isActive = true
        field.widthAnchor.constraint(equalTo: stack.widthAnchor).isActive = true
        stack.setFrameSize(stack.fittingSize)
        alert.accessoryView = stack
        alert.addButton(withTitle: "Save key").keyEquivalent = "\r"
        alert.addButton(withTitle: "Cancel").keyEquivalent = "\u{1b}"
        alert.window.initialFirstResponder = field
        update()
    }

    func controlTextDidChange(_ notification: Notification) { update() }

    @objc func update() {
        let valid = acceptable(field.stringValue)
        let button = alert.buttons[0]
        button.title = remember.state == .on ? "Save key" : "Use key"
        button.isEnabled = valid
        hint.textColor = valid || field.stringValue.isEmpty ? .secondaryLabelColor : .systemRed
    }
}

@MainActor
private func removeAlert() -> NSAlert {
    let alert = makeAlert(title: "Remove the Doubao key?",
        text: "Clear the key for this Magpie session and delete Magpie’s saved key from macOS Keychain. This leaves your shell settings and saved audio unchanged.")
    alert.addButton(withTitle: "Cancel").keyEquivalent = "\u{1b}"
    let remove = alert.addButton(withTitle: "Remove key")
    if #available(macOS 11, *) { remove.hasDestructiveAction = true }
    remove.keyEquivalent = ""
    return alert
}

@MainActor
private func activate() {
    let app = NSApplication.shared
    app.setActivationPolicy(.accessory)
    // A command-line helper has no default Edit menu for Command-V.
    let menu = NSMenu()
    let edit = NSMenu(title: "Edit")
    edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
    edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
    let appItem = NSMenuItem()
    appItem.submenu = NSMenu()
    menu.addItem(appItem)
    let editItem = NSMenuItem()
    editItem.submenu = edit
    menu.addItem(editItem)
    app.mainMenu = menu
    app.activate(ignoringOtherApps: true)
}

@MainActor
private func perform(_ command: String) -> Reply {
    var replacement: String?
    switch command {
    case "load", "status":
        // Authentication-context flags alone do not suppress dialogs for
        // file-based Mac keychains. The setting affects only this one-shot helper.
        let code = SecKeychainSetUserInteractionAllowed(false)
        guard code == errSecSuccess else { return .result(code) }
    case "unlock": break
    case "edit":
        activate()
        let editor = KeyEditor()
        guard editor.alert.runModal() == .alertFirstButtonReturn else { return Reply(status: "cancelled") }
        let key = editor.field.stringValue
        editor.field.stringValue = ""
        guard acceptable(key) else { return Reply(status: "error") }
        if editor.remember.state != .on { return Reply(status: "ok", key: key, remembered: false) }
        replacement = key
    case "remove":
        activate()
        guard removeAlert().runModal() == .alertSecondButtonReturn else { return Reply(status: "cancelled") }
    default: return Reply(status: "error")
    }

    var keychain: SecKeychain?
    let code = SecKeychainCopyDefault(&keychain)
    guard code == errSecSuccess, let keychain else { return .result(code) }
    let item = Credential(keychain: keychain)
    if let replacement { return item.save(replacement) }
    if command == "remove" { return item.remove() }
    return item.fetch(metadataOnly: command == "status")
}

private func isPipe() -> Bool {
    var info = stat()
    guard fstat(STDOUT_FILENO, &info) == 0 else { return false }
    let type = info.st_mode & S_IFMT
    return type == S_IFIFO || type == S_IFSOCK
}

guard isPipe(), CommandLine.arguments.count == 2 else { exit(2) }
MainActor.assumeIsolated {
    guard let response = try? JSONEncoder().encode(perform(CommandLine.arguments[1])) else { exit(2) }
    FileHandle.standardOutput.write(response)
}
