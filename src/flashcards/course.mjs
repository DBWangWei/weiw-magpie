// Authored study material. Slugs are durable identities, independent of cue order.
// Keep the reader and its storage out of this module so another host can import it.
export const course = (() => {
  const id = 'greedy'
  const concepts = []
  const goals = []
  const cards = []
  const edges = []
  const key = (type, slug) => id + '.' + type + '.' + slug

  function concept(slug, name, aliases, domain, definition) {
    concepts.push({id: key('concept', slug), name, aliases, domain, definition})
  }

  function goal(slug, topic, name, rubric) {
    goals.push({id: key('goal', slug), conceptId: key('concept', topic), name, rubric})
  }

  // Steps count from one. Cues count from zero across the entire narration.
  // A family groups questions that give away each other's answers.
  function card(slug, objective, kind, anchor, prompt, answer, hint, family = slug) {
    const [slide, step, cue, quote] = anchor
    cards.push({
      id: key('card', slug), courseId: id, slide, step, cue, quote,
      goalId: key('goal', objective), prompt, answer, hint,
      familyId: key('family', family), kind
    })
  }

  function edge(from, to, kind, route, evidence) {
    edges.push({
      id: key('edge', [from, to, kind, route].join('.')),
      from: key('goal', from), to: key('goal', to), kind, route, evidence
    })
  }

  concept('gain', 'Marginal gain', ['边际增益', '边际收益', 'incremental value', 'Δ(x | S)'],
    'Set functions', 'The change f(S ∪ {x}) − f(S) from adding a candidate x outside S to the current set S.')
  concept('difference', 'Set difference', ['集合差', '差集', 'relative complement'],
    'Finite sets', 'B ∖ A consists of members of B that do not belong to A.')
  concept('coverage', 'Distinct coverage', ['覆盖数', '覆盖函数', 'coverage function'],
    'Unit-weight coverage', 'The score is the number of distinct members in the union of the selected sets.')
  concept('weighted', 'Weighted coverage', ['加权覆盖', '加权覆盖函数'],
    'Weighted sets', 'Sum the fixed weight of each member in the union once. Nonnegative weights preserve monotonicity.')
  concept('greedy', 'Greedy selection', ['贪心选择', '贪心算法', 'greedy algorithm'],
    'Cardinality-constrained optimization', 'At each step choose an unused item with maximum current marginal gain.')
  concept('monotone', 'Monotonicity', ['单调性', 'monotone nondecreasing'],
    'Set functions', 'For A ⊆ B the score satisfies f(A) ≤ f(B). Equality is allowed.')
  concept('submodular', 'Submodularity', ['次模性', '子模性', '边际收益递减', 'diminishing returns'],
    'Set functions', 'For A ⊆ B and x outside B, the marginal gain of x from A is at least its gain from B.')
  concept('telescoping', 'Telescoping sum', ['望远镜求和', '裂项相消'],
    'Finite sums', 'Adding successive changes cancels all intermediate scores, leaving the final score minus the initial one.')
  concept('gap', 'Greedy gap bound', ['贪心差距界', 'one-step bound', 'optimality gap contraction'],
    'Monotone submodular maximization', 'Under a k-slot budget, each exact greedy pick closes at least 1/k of the current gap to the optimum.')
  concept('finite', 'Finite-budget guarantee', ['有限预算保证', 'cardinality bound'],
    'Normalized monotone submodular maximization', 'For k equal-cost slots, k ≥ 1, greedy attains at least [1 − (1 − 1/k)ᵏ] times the optimal score.')
  concept('exponential', 'Exponential tangent inequality', ['指数函数切线不等式', 'exponential lower bound'],
    'Real analysis', 'The graph of the exponential is on or above its tangent at zero. Thus eᵗ ≥ 1 + t for all real t.')
  concept('uniform', 'Uniform greedy guarantee', ['贪心近似保证', '1 − 1/e bound', 'approximation guarantee'],
    'Normalized monotone submodular maximization', 'For any positive feasible slot budget, greedy attains at least (1 − 1/e) times the optimal score.')

  goal('state', 'gain', 'Define a marginal gain', 'Write the new score minus the old score and specify both sets.')
  goal('list', 'difference', 'Identify new members', 'List exactly the members of the second set absent from the first.')
  goal('union', 'coverage', 'Count a union', 'Include every distinct member with multiplicity one.')
  goal('subtract', 'gain', 'Subtract the baseline', 'Give the signed change from the earlier score to the later one.')
  goal('calculate', 'coverage', 'Compute a coverage gain', 'State how many new homes are served and justify the result by listing or subtracting.')
  goal('explain', 'coverage', 'Explain a change in gain', 'Identify the changed baseline and the homes it already covers.')
  goal('weights', 'weighted', 'Break a tie using weights', 'Count only new homes, compare their weights and name the winning stop.')
  goal('transfer', 'coverage', 'Apply coverage to search', 'List the new records and give their count without counting duplicates.')
  goal('counterexample', 'greedy', 'Test greedy optimality', 'Compare the result of each greedy tie choice with a better feasible pair.')
  goal('order', 'monotone', 'Recognize a redundant addition', 'State the order on nested scores and explain what equality means.')
  goal('shrink', 'submodular', 'Compare nested gains', 'Compute both gains, justify the comparison by set inclusion and state the general diminishing-returns inequality.')
  goal('conditions', 'uniform', 'Check the theorem assumptions', 'Identify the three score assumptions, slot constraint and greedy rule. Explain why unequal costs change the problem.')
  goal('zero', 'uniform', 'Interpret a zero optimum', 'Write a valid score inequality, infer the greedy score and explain the undefined ratio.')
  goal('borrow', 'monotone', 'Justify the imagined union', 'Apply inclusion to O, subtract the common baseline and explain why the union can be evaluated.')
  goal('expand', 'telescoping', 'Expand a gain in sequence', 'Use the updated baseline for the second gain and show the cancellation.')
  goal('compare', 'submodular', 'Bound each telescoping term', 'Identify the two nested baselines, verify the new item is unused and orient the inequality.')
  goal('count', 'gap', 'Bound the number of terms', 'Identify the maximum number of missing optimal items and justify padding the bound with nonnegative gains.')
  goal('prove', 'gap', 'Prove the one-step bound', 'Use monotonicity, telescoping, diminishing returns and the k-slot limit. Divide by positive k and update the gap.')
  goal('iterate', 'finite', 'Compute a three-step guarantee', 'Apply the contraction to the remaining gap at each step and convert it to a score.')
  goal('round', 'finite', 'Use integral coverage', 'Compute the real lower bound and round it in the direction required by the inequality.')
  goal('budgets', 'finite', 'Compare different budgets', 'Compute both absolute floors using their own optima and distinguish a floor from an observed score.')
  goal('finite', 'finite', 'Derive the finite bound', 'Use normalization at the start, iterate with a nonnegative factor, then subtract the final gap.')
  goal('tangent', 'exponential', 'Prove the exponential bound', 'Use the tangent at zero, substitute −1/k and justify raising both sides to the kth power.')
  goal('uniform', 'uniform', 'Pass from finite to uniform', 'Bound the missing fraction, reverse the comparison on subtraction and use nonnegativity of the optimum.')

  // Slide 1 · Six homes, two stops
  card('west', 'calculate', 'Calculate',
    [1, 2, 4, 'Recalculate West’s gain.'],
    'Middle already serves homes 2–5. West serves 1–3. How many extra homes would West serve? Show how you know.',
    'One. Only home 1 is new. Equivalently, the union serves five homes and Middle already serves four, so the gain is 5 − 4 = 1.',
    'Mark the homes already served before you add West.', 'street')
  card('definition', 'state', 'Recall',
    [1, 1, 1, 'the number of homes it brings within reach for the first time.'],
    'A set function f scores the current selection S. How do you define the marginal gain of an unused item x?',
    'Δ(x | S) = f(S ∪ {x}) − f(S). The baseline is the score of the current selection S.',
    'Write the selection immediately before and immediately after adding x.')
  card('list', 'list', 'Calculate',
    [1, 1, 1, 'A home with two nearby stops still counts just once.'],
    'A = {2, 4, 5} and B = {1, 2, 4, 6}. List the members of B ∖ A.',
    '{1, 6}. The elements 2 and 4 already belong to A, and 5 was never in B.',
    'Start with B. Cross out anything you also see in A.')
  card('union', 'union', 'Calculate',
    [1, 1, 1, 'A home with two nearby stops still counts just once.'],
    'One stop serves {2, 3, 7} and a second serves {3, 5, 7}. How many homes do the two stops serve together?',
    'Four. The union is {2, 3, 5, 7}. Count homes 3 and 7 once each.',
    'Write one ordered list without repetitions.')
  card('baseline', 'subtract', 'Calculate',
    [1, 2, 4, 'Its gain has fallen from three to one even though its location hasn’t changed.'],
    'A new item changes a score from 12 to 17. What is the signed gain? What would the gain be if the score went from 17 to 12?',
    'The first gain is 17 − 12 = 5. The reverse change gives 12 − 17 = −5. A general set function may decrease.',
    'Which value belongs to the starting selection?')
  card('overlap', 'explain', 'Explain',
    [1, 2, 4, 'Homes 2 and 3 can already reach Middle, so West adds only home 1.'],
    'West reaches homes 1–3 throughout the experiment. Why does its gain fall from three to one after we build Middle, which serves 2–5?',
    'The baseline changes from no service to service for homes 2–5. West still reaches all three homes, but homes 2 and 3 already have service. Only home 1 adds value.',
    'Describe the service available to homes 2 and 3 before each comparison.', 'street')
  card('weighted', 'weights', 'Transfer',
    [1, 3, 5, 'Choose either end to break the tie.'],
    'Middle serves 2–5. West reaches 1–3 and East reaches 4–6. Home 1 is worth 1.5 points and each other home is worth 1. Which stop should a weighted greedy rule add?',
    'West. Its new home 1 contributes 1.5 points. East adds only home 6, worth 1 point. The unweighted tie disappears.',
    'Which homes are still unserved? Read their weights separately.', 'street')
  card('papers', 'transfer', 'Transfer',
    [1, 1, 1, 'the number of homes it brings within reach for the first time.'],
    'Your first search found papers 1, 2 and 4. Your second finds 2, 3, 4 and 6. Which records should you add to the library, and how many additions is that?',
    'Add papers 3 and 6. That is two additions. The library already contained papers 2 and 4.',
    'Treat the identifiers in your current library as the baseline.')
  card('pair', 'counterexample', 'Critique',
    [1, 4, 7, 'The single best stop belongs to neither position in the optimal pair.'],
    'West serves 1–3, Middle serves 2–5 and East serves 4–6. With two slots, can breaking a greedy tie differently rescue optimality?',
    'No. Middle is the unique best first pick with four homes. Either end then adds one, making five. West and East together serve all six. The first choice prevents the optimal pair.',
    'Compare both pairs containing Middle with the pair that excludes it.', 'street')

  // Slide 2 · The guarantee
  card('redundant', 'order', 'Explain',
    [2, 1, 10, 'A stop may be redundant, but opening it cannot take service away from anyone.'],
    'A new stop reaches only homes that already have service. What does monotonicity require for A ⊆ B, and does this stop violate it?',
    'Monotonicity requires f(A) ≤ f(B). Adding the redundant stop leaves the score unchanged. A zero gain satisfies the inequality.',
    'Decide whether the order relation has to be strict.')
  card('nested', 'shrink', 'Calculate',
    [2, 1, 11, 'compares the same candidate on two nested starting sets.'],
    'West reaches {1, 2, 3}. Earlier coverage grows from A = {2} to B = {2, 3, 4, 5}. Compute West’s two gains. Why can the second never exceed the first when A ⊆ B? State the general diminishing-returns inequality too.',
    'West adds {1, 3} to A and {1} to B, giving gains 2 and 1. Any home absent from B must also be absent from A, so every new home from B is also new from A. For a submodular set function, X ⊆ Y and x outside Y imply Δ(x | X) ≥ Δ(x | Y).',
    'List the new homes twice and compare the lists.')
  card('hypotheses', 'conditions', 'Recall',
    [2, 1, 8, 'Each uses one slot.'],
    'State the assumptions behind the 1 − 1/e guarantee taught here. Would an arbitrary money budget with unequal item costs meet these assumptions?',
    'The set function is normalized, monotone and submodular on a finite pool. A budget of k equal slots permits at most k items, with 1 ≤ k ≤ pool size. Greedy takes a largest available gain at each of k picks. Unequal costs can change which sets are feasible, so this proof alone gives no such guarantee for that budget.',
    'Check the starting score, the order of scores, the order of gains and the unit consumed by a pick.')
  card('zero', 'zero', 'Critique',
    [2, 1, 12, 'The inequality still makes sense when the optimum is zero, even though a ratio would be undefined.'],
    'Under the greedy theorem’s assumptions the optimum is zero. A student reports that greedy got 63.2% of it. What can you safely report?',
    'The guarantee gives f(Sₖ) ≥ (1 − 1/e) · 0 = 0. Feasibility gives f(Sₖ) ≤ 0, hence the score is zero. The ratio 0/0 is undefined.',
    'Write the theorem as an inequality between scores. What upper bound does optimality give?')

  // Slide 3 · One greedy step
  card('union-bound', 'borrow', 'Explain',
    [3, 2, 18, 'The imagined route uses three stops.'],
    'O is optimal and S is the current set. Why is f(S ∪ O) − f(S) at least f(O) − f(S), even when S ∪ O exceeds the slot budget?',
    'O ⊆ S ∪ O, so monotonicity gives f(O) ≤ f(S ∪ O). Subtract f(S) from both sides. The function scores every subset. We only evaluate this union for the proof.',
    'Which sets are nested? Distinguish computing a score from building a feasible route.')
  card('cancel', 'expand', 'Calculate',
    [3, 3, 19, 'Each gain is the ending score minus the starting score, so the intermediate scores cancel.'],
    'Unused items a and b are added to S in that order. Expand f(S ∪ {a, b}) − f(S) as two marginal gains and name the term that cancels.',
    'Δ(a | S) + Δ(b | S ∪ {a}). The first gain ends at f(S ∪ {a}) and the second starts there, so that intermediate score cancels.',
    'What is the selected set immediately before adding b?')
  card('baseline-bound', 'compare', 'Prove',
    [3, 3, 20, 'The starting set has shrunk or stayed the same, so submodularity says each gain can only increase or stay equal.'],
    'A telescoping sum adds a fresh item x after reaching T ⊇ S. In which direction does the sum change if you replace Δ(x | T) by Δ(x | S)? Justify it.',
    'The sum can only increase or stay equal. Since S ⊆ T and x is outside T, diminishing returns gives Δ(x | T) ≤ Δ(x | S). Each such replacement gives an upper bound.',
    'Name the smaller baseline and check that the candidate is outside the larger one.', 'proof')
  card('terms', 'count', 'Critique',
    [3, 4, 23, 'three gains smaller than 4 could never add up to 12.'],
    'After i greedy picks, why bound the sum of gains of O ∖ S by kg rather than (k − i)g, where g is the largest current gain?',
    'The optimal set O may be disjoint from S, so up to k of its items can be missing even when i slots have been used. Each gain is at most g and monotonicity gives g ≥ 0, allowing up to k copies of g in the bound.',
    'Must the greedy picks belong to O? Check the sign of g when there are fewer than k terms.', 'proof')
  card('one-step', 'prove', 'Prove',
    [3, 4, 24, 'The next step starts with a smaller gap whenever the current gap is positive.'],
    'After i < k picks, let S be the current selection, O an optimum, G = f(O) − f(S), and g the largest unused gain. For a monotone submodular score and k ≥ 1 slots, prove g ≥ G/k and bound the next gap.',
    'Monotonicity gives G ≤ f(S ∪ O) − f(S). Expand the union gain by adding O ∖ S one at a time. Diminishing returns bounds each term above by its gain at S, hence by g. There are at most k terms and g ≥ 0. Thus G ≤ kg. Divide by k, then subtract g to get G − g ≤ (1 − 1/k)G.',
    'Start by comparing O with S ∪ O. How could you express the union gain as a sum?', 'proof')

  // Slide 4 · Shrinking the gap
  card('thirds', 'iterate', 'Calculate',
    [4, 1, 27, 'The striped part is the gap at this bound.'],
    'The optimum is 27, the starting score is zero and k = 3. If each pick recovers exactly a third of the current gap, what gap remains after each pick? What is the final score?',
    'The gaps are 18, 12 and 8. The final score is 27 − 8 = 19, or 19/27 of the optimum.',
    'Each step leaves the same fraction of the previous gap. Update that gap before the next pick.')
  card('integer', 'round', 'Explain',
    [4, 2, 29, 'Since coverage is an integer, greedy must serve at least five.'],
    'A two-slot coverage problem has optimum six homes and a guaranteed fraction of 3/4. What integer lower bound follows? Would this rounding work for arbitrary real-valued weights?',
    'The lower bound is 4.5, so an integer score must be at least five. With arbitrary real-valued weights, a score of exactly 4.5 could be valid.',
    'Find the least integer that satisfies the score inequality.', 'street')
  card('denominators', 'budgets', 'Critique',
    [4, 4, 32, 'Each budget is compared with its own best feasible set.'],
    'With two slots the guarantee is 75% of an optimum of 80. With three slots it is 19/27 of an optimum of 108. Does the smaller percentage imply fewer guaranteed points?',
    'No. The first floor is 0.75 × 80 = 60 points. The second is (19/27) × 108 = 76 points. Each uses its own optimum, and either actual score may exceed its floor.',
    'Convert each fraction to points using the optimum at that budget.')

  // Slide 5 · The constant
  card('finite', 'finite', 'Prove',
    [5, 1, 35, 'With two picks this leaves at most a quarter of the optimum missing.'],
    'Suppose Gᵢ₊₁ ≤ qGᵢ with q = 1 − 1/k for k ≥ 1. From a normalized start, derive the finite score bound after k picks. Check k = 1.',
    'Normalization gives G₀ = f(O). Since q ≥ 0, iteration preserves the inequality and gives Gₖ ≤ qᵏ f(O). Subtracting yields f(Sₖ) ≥ (1 − qᵏ)f(O). For k = 1, q = 0 and greedy is exact.',
    'Write the first two substitutions. Which quantity must you subtract from the optimum?', 'guarantee')
  card('tangent', 'tangent', 'Prove',
    [5, 2, 38, 'Convexity places the entire curve on or above the tangent.'],
    'Using the tangent to the exponential at zero, prove (1 − 1/k)ᵏ ≤ 1/e for every integer k ≥ 1. Why is k = 1 allowed?',
    'Convexity gives eᵗ ≥ 1 + t. Put t = −1/k to obtain 1 − 1/k ≤ exp(−1/k). Both sides are nonnegative, even at k = 1. Raising to k preserves order and gives exp(−1) = 1/e on the right.',
    'Find the tangent line using the value and derivative at zero. Which input makes its value 1 − 1/k?')
  card('constant', 'uniform', 'Prove',
    [5, 1, 37, 'Subtract the gap from the optimal score.'],
    'For a normalized monotone submodular score, combine the finite-budget guarantee and the exponential bound to obtain a guarantee independent of k. Why can k = 2 give a stronger promise?',
    'The missing fraction (1 − 1/k)ᵏ is at most 1/e, so its complement is at least 1 − 1/e. As f(O) ≥ 0, greedy scores at least (1 − 1/e)f(O). At k = 2 the finite factor is 1 − (1/2)² = 3/4, larger than about 0.632.',
    'Start with an upper bound on the gap. Check the direction when converting it to a lower bound on the score.', 'guarantee')

  // Incoming requirements within a route are cumulative. Alternative routes
  // are local to the target goal. Supporting examples never gate a proof.
  edge('list', 'calculate', 'requires', 'listing', 'List each newly reached home and count that list.')
  edge('union', 'calculate', 'requires', 'scores', 'Find the total number served after adding the stop.')
  edge('subtract', 'calculate', 'requires', 'scores', 'Subtract the earlier score from the new total.')
  edge('list', 'weights', 'requires', 'listing', 'Identify which homes contribute new weight.')
  edge('list', 'transfer', 'requires', 'listing', 'The answer must name the individual new paper identifiers.')
  edge('calculate', 'transfer', 'related', 'coverage', 'Both tasks count distinct additions in different settings.')
  edge('calculate', 'explain', 'helpful', 'street', 'Recalculating West makes the change in baseline visible.')
  edge('calculate', 'counterexample', 'helpful', 'street', 'The second gain explains why either end leaves one home out.')
  edge('calculate', 'prove', 'helpful', 'street', 'The two missing homes illustrate a gap that one pick can halve.')
  edge('state', 'shrink', 'helpful', 'notation', 'Writing both increments clarifies which set supplies the baseline.')
  edge('order', 'borrow', 'requires', 'union', 'Compare the score of O with that of its superset.')
  edge('state', 'expand', 'requires', 'sequence', 'The ending score of one increment starts the next.')
  edge('state', 'compare', 'requires', 'nested', 'Read each marginal gain relative to its own baseline.')
  edge('shrink', 'compare', 'requires', 'nested', 'Apply the diminishing-returns comparison to the same unused item.')
  edge('order', 'count', 'requires', 'maximum', 'Monotonicity ensures that padding an upper bound with copies of g is safe.')
  edge('borrow', 'prove', 'requires', 'telescoping', 'First bound the gap by the gain from adding O.')
  edge('expand', 'prove', 'requires', 'telescoping', 'Write the imagined gain as a sequence of increments.')
  edge('compare', 'prove', 'requires', 'telescoping', 'Replace each increment with an upper bound measured at S.')
  edge('count', 'prove', 'requires', 'telescoping', 'Use the number of missing optimal items to bound the sum by kg.')
  edge('prove', 'finite', 'helpful', 'recurrence', 'The finite-bound exercise supplies the recurrence. Deriving it explains why it applies.')
  edge('iterate', 'finite', 'helpful', 'example', 'The three-pick calculation illustrates the general iteration.')
  edge('finite', 'uniform', 'requires', 'complement', 'Start with the finite lower bound on the achieved score.')
  edge('tangent', 'uniform', 'helpful', 'exponential', 'The combination uses the exponential inequality. Its tangent proof can be studied separately.')
  edge('conditions', 'zero', 'helpful', 'domain', 'Review when the guarantee applies before interpreting it at zero.')

  return {id, title: 'Submodular functions', revision: '1', concepts, goals, cards, edges}
})()
