# 豆包旁白与本机音频缓存

中文音色默认使用 **Vivi 2.0 · 东北话**。之前单独选择过音色的浏览器会保留原选择。想切换时，在「设置 → Narration → Chinese voice」中选择新音色。

## 首次开通

1. 在[火山引擎语音控制台](https://console.volcengine.com/speech/new/overview?projectName=default)选择项目，在「开通管理」启用语音合成大模型 2.0，核对试用额度、计费方式和音色权限。需要补充余额时可前往[充值中心](https://console.volcengine.com/finance/fund/recharge)。单纯试听无需开通识别服务。[控制台说明](https://docs.volcengine.com/docs/doubao-voice/console-guidance?lang=zh)
2. 在同一项目的「API 管理」取得语音 API Key。请勿把密钥填入音色 ID、HTML、命令行参数或仓库。
3. 在 Mac 上安装 Node.js 24.2 或以上版本。双击 **Start Magpie with Doubao.command** 启动本机服务。首次使用需要 Apple Command Line Tools 编译原生密码窗口。没有编译工具时，仍可使用环境变量和离线音频。
4. 在本机阅读器按 `,` 打开设置，选择 **Narration → Doubao Account**，也可以直接搜索「钥匙串」。如果双击 HTML，账号面板只提供启动说明。
5. 选择 **Save API Key** 或 **Replace key**，在弹出的 macOS 密码窗口输入密钥。勾选 **Remember in macOS Keychain**，下次启动时由本机服务自动读取。取消勾选只在当前服务进程使用新密钥，钥匙串中的旧密钥保持原样。
6. **Test connection** 会先请求确认，再用当前密钥和 Vivi 2.0 东北话合成「今天的天空很蓝。」测试会绕过缓存，可能计费。成功表示本次合成收到有效音频，其他音色或识别服务的权限需另行确认。

## 账号管理和隐私

- 凭据由 macOS 的[钥匙串](https://support.apple.com/guide/keychain-access/what-is-keychain-access-kyca1083/mac)保护，项目名为 **Magpie · Doubao Speech**。阅读器的两个本机版本共享当前 macOS 用户的这一条记录。网页只接收状态和测试结果，输入框是独立的系统窗口。
- 启动时优先读取钥匙串。若没有可用记录，使用后端进程的 `DOUBAO_SPEECH_API_KEY` 环境变量。系统拒绝静默读取时，可选择 **Unlock Keychain** 在 macOS 中授权。没有密钥时仍可播放现有音频。
- **Replace key** 不会回填原密钥。选择取消时保持原状。**Remove key** 需要在 macOS 确认，随后清除本次服务使用的密钥和已保存的钥匙串记录。该操作不修改外部环境变量，不删除录音，也不注销火山引擎账号里的 API Key。
- 每个已运行的服务进程会持有自己的会话密钥。更改后请重启其他正在使用旧密钥的本机服务。终端中按 Control+C 可以停止相应服务。

## 音色

| 试听项 | 音色 ID | 合成设置 |
| --- | --- | --- |
| 小何 2.0，普通话女声 | `zh_female_xiaohe_uranus_bigtts` | `explicit_language=zh-cn` |
| Vivi 2.0，普通话女声 | `zh_female_vv_uranus_bigtts` | `explicit_language=zh-cn` |
| **Vivi 2.0，东北话（默认）** | `zh_female_vv_uranus_bigtts` | `explicit_dialect=dongbei` |
| 英语 | 在[音色库](https://docs.volcengine.com/docs/doubao-voice/tone-list-3?lang=zh)试听后填入有权限的 ID | `explicit_language=en` |

[官方方言示例](https://docs.volcengine.com/docs/doubao-voice/http-chunked-sse-unidirectional-streaming-v3?lang=zh)明确给出了 Vivi 合成东北话的组合。小何用于普通话。[V3 HTTP 参数](https://docs.volcengine.com/docs/doubao-voice/unidirectional-streaming-text-to-speech-http?lang=zh)中的英语语言选项不能保证澳大利亚口音。英文音色保留给授课人决定。浏览器朗读在没有手动选择时会优先查找设备上可用的澳大利亚英语女声，例如 Karen。

## 准备与播放

1. 在本机服务打开的阅读器中按 `,`，搜索「缓存」。**Local audio · 本机缓存** 默认开启。**Preview 中文** 和 **Preview EN** 使用各自的固定短句，第一次合成可能计费，后续优先复用同一音色的样本。
2. 在 **Prepare narration** 中选择语言和范围。可以生成当前段落、当前幻灯片的主讲稿、全课主讲稿，或者主讲稿和全部进阶内容。英文需先填写音色 ID。
3. 界面显示已经匹配的段数。点击 **Prepare** 查看确认信息，只有再点 **Generate audio** 才会将缺少的讲稿分段发给豆包。服务使用本机课件内置的讲稿，笔记、学习记录以及课程 HTML 不会上传。停止或关闭设置可中断后续合成。已完成的部分保留，已发出的请求仍可能计费。
4. 准备完成后，语音来源切换为 **Saved Doubao audio first**。用 `L` 选择对应语言，按 `V` 播放。当前段落有匹配音频时优先播放，缺少时依次尝试内嵌录音和浏览器语音。普通播放、翻页和拖动进度条都不会触发豆包计费。若想强制使用原录音或设备语音，直接在 Voice source 切换即可。
5. 若需重做某句，在 **Current passage** 下点 **Regenerate passage** 并确认。成功后，引用同一段音频的课程都会使用新版本。请求失败时保留原录音。

直接双击 HTML 仍可使用原有录音和浏览器语音。要使用本机缓存，请从启动器进入。已经生成的内容可以在启动时跳过密钥后播放，需使用相同的语言和音色。

## 如何复用和清理

假设第 3 页有四句讲稿，只改了第二句。再次准备该页时，原有的第一、三、四句可以直接复用。即使文件改了名字，内容没变的部分也能复用。

- **匹配依据**包括发送给豆包的完整分段文字、标点、语言、方言、音色 ID、模型、合成选项和音频格式。文件路径、API Key 和播放器倍速不影响复用。切换回原音色时，尚未清理的音频可以继续使用。
- **文件位置**默认为 `~/.weiw-magpie/speech-cache/`。可通过后端的 `MAGPIE_DATA_DIR` 指定其他父目录。缓存中包含可直接收听的 WAV 文件，SQLite 保存摘要、大小、访问顺序、课程引用和固定状态。密钥和讲稿正文不写入该数据库。课件较敏感时请保护好这个目录。
- **关闭或重开浏览器**不影响本机文件。清除浏览器数据可能重置音色选择，重新选择原音色即可。网页只临时持有音频地址，播放结束或停止后会释放。
- **容量上限为 500 MB，清理目标为 300 MB**。按 WAV 文件实际字节数统计，1 MB 为 1,000,000 字节。超过上限时，优先清理最久未使用且未固定的录音。没有固定过期日。相同文件只计一次。
- **Pin this lesson** 保护本课引用的录音，自动清理会跳过它们。固定内容较多时，清理可能无法降到 300 MB。固定音频占满上限时，先取消固定或手动清理，再继续生成。
- **关闭缓存**只暂停复用和写入，已有文件仍然保留。此时每次试听都可能计费。重新开启即可继续使用。
- **Clear lesson** 移除本课引用，其他课程仍在使用的文件会保留。**Clear all** 清除所有课程的缓存，包括已固定的音频。两种操作都需确认，均不影响课件内嵌的录音、笔记和闪卡。

## 排查问题

后端按顺序解码 24 kHz PCM 数据，只有收到完成码 `20000000` 才会封装 WAV 并保存。HTTP 响应仍使用 `Cache-Control: no-store`，由本机服务统一管理文件。

若请求出错，可用返回的状态码和 `X-Tt-Logid` 排查。项目的自动测试使用模拟响应。可选的开发者回转检查与试听分开运行，`node library/check-speech.mjs make` 把固定测试句「今天的天空很蓝。」合成的 WAV 发送到标准输出管道。它不会自动上传或保存文件。只有已开通[录音识别](https://docs.volcengine.com/docs/doubao-voice/recording-file-recognition-lite-http?lang=zh)并能为该样本提供短期签名 HTTPS 地址时，才在后端环境中设置 `DOUBAO_TEST_AUDIO_URL` 并运行 `node library/check-speech.mjs verify`。两步均可能产生费用。
