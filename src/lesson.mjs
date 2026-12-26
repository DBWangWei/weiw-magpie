// Each step starts with a navigation label. Every following string is a
// separate passage, paired by position with an entry in narration.mjs.
export default [
  {
    id: 'p01', name: 'The greedy rule', topic: 'Worked example', title: 'Which two stops would you open?',
    steps: [
      ['Compare the sites',
        'Six homes line a street. The town can open two bus stops. West would serve homes 1–3, Middle would serve 2–5, and East would serve 4–6. Can you pick a pair that serves everyone?',
        'A home with two nearby stops still counts just once. The <strong>marginal gain</strong> of a stop is the number of homes it brings within reach for the first time.',
        'Greedy chooses the largest available gain at each turn. At the start, the gains from west to east are three, four and three.'],
      ['Choose Middle',
        'Open Middle first. Four homes now have service. To use the remaining slot well, check which homes each candidate would add to those four.',
        'Recalculate West’s gain. Homes 2 and 3 can already reach Middle, so West adds only home 1. Its gain has fallen from three to one even though its location hasn’t changed.'],
      ['Break the tie',
        'East adds only home 6. Choose either end to break the tie. Both greedy routes finish with five homes served. Which home loses out depends on your choice.'],
      ['Compare the best pair',
        'Try West and East together. Their service areas meet without overlapping. This pair reaches all six homes, which proves it is optimal.',
        'The single best stop belongs to neither position in the optimal pair. Greedy earns five sixths of the best score here. How much of the optimum can it guarantee on other streets?']
    ]
  },
  {
    id: 'p02', name: 'The guarantee', topic: 'Theorem', title: 'When does greedy have a guarantee?',
    steps: [
      ['Check the assumptions',
        'Start with a finite set of candidates and a positive integer budget $k$ no larger than the number of candidates. Each uses one slot. Greedy starts empty and takes an unused item with maximum marginal gain at each of $k$ turns.',
        'Write $f(S)$ for the score of a set $S$. Assume the score is defined for every subset and is <strong>normalized</strong>, so $f(\\varnothing)=0$. An empty route reaches no homes.',
        '<strong>Monotonicity</strong> means $f(A)\\le f(B)$ whenever $A\\subseteq B$. A stop may be redundant, but opening it cannot take service away from anyone.',
        '<strong>Submodularity</strong> compares the same candidate on two nested starting sets. For $A\\subseteq B$ and $x\\notin B$, the gain $\\Delta(x\\mid A)$ is at least $\\Delta(x\\mid B)$. In our example, a larger route leaves fewer opportunities to reach a new home.',
        'Let $O$ be an optimal set of at most $k$ items and $S_k$ the greedy result. Under these assumptions, $f(S_k)\\ge(1-1/e)f(O)$. The factor is about 63.2%. The inequality still makes sense when the optimum is zero, even though a ratio would be undefined.']
    ]
  },
  {
    id: 'p03', name: 'One greedy step', topic: 'Proof', title: 'How much can one pick recover?',
    steps: [
      ['Measure the gap',
        'Pause after $i$ picks, with $i<k$. Call the current selection $S_i=S$. The gap $G_i=f(O)-f(S)$ is nonnegative because $S$ is feasible.',
        'For an unused item $x$, define $\\Delta(x\\mid S)=f(S\\cup\\{x\\})-f(S)$. Let $g$ be the largest such gain. Greedy is about to earn exactly $g$.',
        'After opening Middle, we have a score of four and an optimum of six. The gap is two. One more stop can recover one of those two points. Can we always recover at least $G_i/k$?'],
      ['Compare with the optimum',
        'Imagine adding every missing item from $O$ to $S$. The union contains $O$, so monotonicity gives $f(S\\cup O)\\ge f(O)$.',
        'Subtract the same starting score on both sides. The imagined improvement $f(S\\cup O)-f(S)$ is at least the gap $G_i$.',
        'For our street this amounts to adding West and East to Middle. The imagined route uses three stops. We can still evaluate it because the score is defined on every subset. The actual greedy pick uses just one more slot.'],
      ['Compare the baselines',
        'Add the missing items one at a time. Each gain is the ending score minus the starting score, so the intermediate scores cancel. This telescoping sum gives the exact improvement from $S$ to $S\\cup O$.',
        'Now measure every increment from the original set $S$. The starting set has shrunk or stayed the same, so submodularity says each gain can only increase or stay equal.',
        'The new sum therefore bounds the gap from above. We can count a home twice in this estimate if two extra stops overlap. That only makes the upper bound more generous.'],
      ['Count the terms',
        'Each gain measured at $S$ is at most $g$. There are at most $k$ terms because all the missing items come from $O$, which may be disjoint from $S$. Monotonicity makes $g$ nonnegative, so even a shorter sum is at most $kg$. We have $G_i\\le kg$.',
        'Divide by $k$ to obtain $g\\ge G_i/k$. For a gap of 12 and three slots, three gains smaller than 4 could never add up to 12.',
        'After one greedy pick, $G_{i+1}=G_i-g\\le(1-1/k)G_i$. The next step starts with a smaller gap whenever the current gap is positive.']
    ]
  },
  {
    id: 'p04', name: 'Shrinking the gap', topic: 'Experiment', title: 'A fraction of what remains',
    steps: [
      ['Three picks',
        'Suppose the optimal score is 27 and the budget is three. With an empty selection the entire 27 is missing. The first pick recovers at least nine points.',
        'Follow the boundary case where every pick recovers exactly a third of the current gap. The gap falls to 18, then 12, then 8. The gains are nine, six and four.',
        'So the guaranteed score is $27-8=19$, or $19/27$ of the optimum. The striped part is the gap at this bound. A particular greedy run may close more of it.'],
      ['Two picks',
        'For two slots each pick leaves at most half the current gap. Two halves multiply to a quarter, leaving a guaranteed score of three quarters of the optimum.',
        'Return to the six homes. Three quarters of six is 4.5. Since coverage is an integer, greedy must serve at least five. Our five-home route reaches this rounded lower bound.'],
      ['Five picks',
        'For five slots the first pick need only recover a fifth of the gap. We get five chances to shrink it, each by at least that fraction.',
        'The missing fraction is at most $(4/5)^5$. Its complement is $0.67232$, so even the bound guarantees over 67% of the optimal score.'],
      ['Twenty picks',
        'With 20 slots the bound is about 64.2%. Each budget is compared with its own best feasible set. Comparing percentages alone tells us little about how many points a larger budget buys.',
        'For instance, 75% of 80 is 60, while $19/27$ of 108 is 76. Here the smaller percentage guarantees 16 more points.']
    ]
  },
  {
    id: 'p05', name: 'The constant', topic: 'Conclusion', title: 'Why does 63.2% keep appearing?',
    steps: [
      ['From a gap to a score',
        'Write $q=1-1/k$. Normalization gives $G_0=f(O)$. At each turn the new gap is at most $q$ times the preceding one.',
        'Because $q\\ge0$, repeated substitution yields $G_k\\le q^k f(O)$. With two picks this leaves at most a quarter of the optimum missing.',
        'For a single slot $q=0$ and greedy is exact. For every positive integer $k$, the missing fraction $q^k$ is at most $1/e$.',
        'Subtract the gap from the optimal score. This gives $f(S_k)\\ge(1-q^k)f(O)$. As $f(O)\\ge0$, the uniform lower bound is $(1-1/e)f(O)$. Keep the stronger finite bound when you know the budget.'],
      ['Prove the exponential bound',
        'The exponential curve $y=e^t$ has value one and slope one at zero. Its tangent there is $y=1+t$. Convexity places the entire curve on or above the tangent.',
        'Choose $t=-1/k$. The height of the tangent is exactly our factor $q$, giving $0\\le1-1/k\\le e^{-1/k}$.',
        'Raise both sides to the power $k$. Nonnegativity preserves the order, including when $k=1$. The exponential simplifies to $e^{-1}=1/e$.',
        'At most about 36.8% of the optimum can remain missing after all the picks. The complementary 63.2% is a guarantee across budgets. On the street we actually reached five of six homes, about 83.3%.']
    ]
  }
]
