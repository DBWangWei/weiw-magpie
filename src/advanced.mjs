// An advanced tab has one pair of spoken summaries per paragraph.
function tab(label, ...paragraphs) {
  return {
    label,
    html: paragraphs.map(([body]) => '<p>' + body + '</p>').join(''),
    lines: paragraphs.map(([, en]) => en),
    linesZh: paragraphs.map(([, , zh]) => zh)
  }
}

export default {
  p01: [
    tab('Weighted homes',
      ['Suppose home 1 has a higher priority. Give it a weight of 1.5 and every other home a weight of one. West now starts at 3.5, Middle at four and East at three. Middle still wins the first slot.',
       'Give home one a weight of one and a half. West rises to three and a half points, still behind Middle.',
       '把一号住户的权重提高到一点五，其他住户仍然算一分。西站的起始得分变成三点五，还是低于中站的四分。'],
      ['With Middle open, West adds 1.5 points and East adds one. The tie disappears. Greedy finishes at 5.5 points, while West and East together would reach 6.5. Changing the weights made the next decision easier without curing the first decision.',
       'Now West wins the second slot. Greedy earns five and a half points, one short of the optimum.',
       '选了中站之后，西站新增一点五分，东站只新增一分。贪心算法得到五点五分，比最优值少一分。']),
    tab('Paper search',
      ['A literature search has found papers 1, 2 and 4. A second query returns 2, 3, 4 and 6. Think of a query as a stop and a paper as a home. Which results are new?',
       'Your second search returns four papers. Compare their identifiers with the three already in your library.',
       '第二次检索找到了四篇论文。把它们的编号和已经收藏的三篇论文逐一对照。'],
      ['Papers 3 and 6 are new. The marginal gain is two, and the library grows to five papers. This calculation assumes stable identifiers. Counting a preprint and its journal version as one work requires deciding that equivalence before taking the set difference.',
       'Only papers three and six are new. The count depends on whether two versions represent a single work.',
       '新增的只有三号和六号论文。先要确定预印本和期刊版算不算同一篇作品，才能准确地去重。'])
  ],
  p02: [
    tab('Why coverage works',
      ['Let $C(S)$ be the homes served by stops in $S$, and let $H_x$ be the homes near a new stop $x$. The new homes are exactly $H_x\\setminus C(S)$. This gives a direct proof of diminishing returns.',
       'List the homes near the candidate and remove every home already served. What remains gives the gain.',
       '列出候选站附近的住户，再去掉已经有服务的住户。剩下的户数就是增益。'],
      ['For $A\\subseteq B$ we have $C(A)\\subseteq C(B)$. Removing the larger covered set leaves a subset of the homes that survived the first removal. Counting the survivors, or summing their nonnegative weights, preserves that inequality.',
       'Starting with more coverage leaves fewer possible additions. The argument also works for nonnegative weights.',
       '已有的覆盖范围越大，能新增的住户就越少，或者保持不变。权重非负时，同样的推理也成立。']),
    tab('Unequal costs',
      ['Consider three sites with disjoint service areas and a budget of ten coins. The first site reaches six homes and costs ten. The other two each reach five homes and cost five coins apiece.',
       'One expensive site reaches six homes. Two sites at half the price each reach five different homes.',
       '昂贵的站能覆盖六户。另两个站的造价分别是它的一半，各自覆盖五户，而且互不重叠。'],
      ['Largest gain first spends all ten coins on six homes. The other two sites together reach ten homes for the same cost. Six tenths falls below $1-1/e$. Coverage still has diminishing returns. The assumption that each choice uses one equal slot has changed.',
       'Choosing by raw gain reaches only sixty percent of the optimum here. The equal-slot assumption matters.',
       '单看新增户数，只能达到最优值的百分之六十。这个例子说明，每项消耗相同名额的条件很重要。'])
  ],
  p03: [
    tab('Bound the optimum',
      ['The one-step proof gives a useful check partway through a run. Rearrange $G_i\\le kg$ to get $f(O)\\le f(S_i)+kg$. The current score and the largest unused gain give a ceiling on the unknown optimum.',
       'Add the current score to the best remaining gain times the total budget. This bounds the optimal score from above.',
       '用当前得分加上最大剩余增益乘以总名额数，就得到了最优值的一个上界。'],
      ['After Middle the ceiling is $4+2\\times1=6$. If the best remaining gain were zero, the ceiling would equal the current score. Then the current selection would already be optimal, even with slots left.',
       'Middle gives an upper bound of six. A best gain of zero would certify optimality immediately.',
       '选了中站后，上界是六。若最大剩余增益为零，就能直接证明当前方案已经最优。']),
    tab('Approximate greedy',
      ['Suppose the chosen gain at every step is at least a fraction $\\alpha$ of the largest available gain, with $0<\\alpha\\le1$. Since that largest gain is at least $G_i/k$, each choice now recovers at least $\\alpha G_i/k$.',
       'If every pick earns at least ninety percent of the best available gain, keep that same factor in the one-step proof.',
       '假如每次选择都至少拿到最佳增益的百分之九十，就把这个系数保留在单步证明里。'],
      ['Iteration gives the factor $1-(1-\\alpha/k)^k$. Inspecting 90% of candidates alone gives no such per-step promise. Of ten candidates with gains 100, 1, 1, 1, 1, 1, 1, 1, 1, 1, the nine inspected could all have gain one.',
       'Inspecting nine of ten candidates can miss the only valuable one. A sampling fraction alone cannot certify a gain fraction.',
       '十个选项只检查九个，可能恰好漏掉唯一的高分项。抽样比例本身无法保证拿到多少增益。'])
  ],
  p04: [
    tab('Rounding',
      ['For an integer score, round a lower bound up to the nearest integer. In the six-home example, a score of four violates the lower bound of 4.5, so the smallest admissible score is five.',
       'Four falls short of four and a half. The first possible whole score is five.',
       '四分达不到四点五分的下界。满足条件的最小整数是五。'],
      ['Check the units before rounding. If every contribution is a multiple of half a point, a bound of 4.3 guarantees 4.5 points. For arbitrary real weights, rounding the lower bound upward can overstate what greedy earns.',
       'Half-point units let us round four point three up to four and a half. General real weights offer no such shortcut.',
       '如果得分以半分为单位，四点三分的下界能提高到四点五分。权重是任意实数时，就没有这个保证了。']),
    tab('A tight example',
      ['Can the two-pick guarantee of 75% actually occur? Take four homes. Stop A covers homes 1 and 2, B covers 3 and 4, and C covers 2 and 3. All three are tied at the start.',
       'Three sites each reach two homes. The first two sites together reach all four, and the third covers the middle pair.',
       '三个站各自覆盖两户。前两个站合起来能覆盖全部四户，第三个站覆盖中间两户。'],
      ['A greedy tie break that chooses C first leaves only one new home at either remaining site. The score is three, while A and B reach all four. This valid run attains the bound exactly. A different first choice can do better.',
       'Pick C first and the final score is three out of four. So the two-slot bound can be exact.',
       '如果先选第三个站，最后只能覆盖四户里的三户，恰好达到两个名额时的保证比例。'])
  ],
  p05: [
    tab('Log proof',
      ['For $k>1$ put $u=1/k$. On the interval from zero to $u$, the function $1/(1-t)$ is at least one. Its integral is $-\\log(1-u)$, which must therefore be at least $u$.',
       'Integrating the reciprocal of one minus t gives a short proof that the log of one minus u is at most negative u.',
       '对一减去变量的倒数做积分，可以证明，一减去一个正数的自然对数，不超过这个正数的相反数。这里的正数小于一。'],
      ['Multiply $\\log(1-1/k)\\le-1/k$ by $k$ and exponentiate to recover $(1-1/k)^k\\le1/e$. At $k=1$ the logarithm is undefined, so evaluate the original power directly. It is zero.',
       'Multiply by the budget and exponentiate. Handle one slot separately because the logarithm of zero is undefined.',
       '两边乘以预算，再取指数。只有一个名额时，零没有对数，要直接算原来的幂，结果是零。']),
    tab('The limit',
      ['For $k>1$, the same integrand $1/(1-t)$ stays between one and $k/(k-1)$ on $[0,1/k]$. Integrating and multiplying by $k$ gives $1\\le-k\\log(1-1/k)\\le k/(k-1)$.',
       'Bound the integrand by its values at the two endpoints. This traps the scaled negative logarithm between one and a quantity approaching one.',
       '用两个端点的函数值夹住被积函数。积分并放大以后，结果就夹在一和另一个趋近于一的数之间。'],
      ['Both endpoints approach one, so the missing fraction $(1-1/k)^k$ approaches $1/e$. The guaranteed score fraction therefore approaches $1-1/e$. This limit describes the bound. A family of actual problems could still have greedy find an optimum every time.',
       'The guaranteed fraction approaches sixty-three point two percent. A particular sequence of problems can still be solved exactly by greedy.',
       '保证比例逐渐接近百分之六十三点二。对于某一系列具体问题，贪心算法仍然可能每次都找到最优解。'])
  ]
}
