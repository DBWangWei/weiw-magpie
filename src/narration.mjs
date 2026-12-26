// Each pair contains English and Mandarin speech for one highlight.
export default {
  p01: [
    [
      ['Pick two stops for the six homes. West serves one through three, Middle two through five, and East four through six.',
       '六户人家只能建两个车站。西站覆盖一到三号，中站覆盖二到五号，东站覆盖四到六号。你会选哪两个？'],
      ['Count each home once. A stop’s marginal gain is how many homes get service for the first time.',
       '每户只算一次。新增一站能让多少户第一次坐上公交车，这个数就是它的边际增益。'],
      ['Greedy takes the biggest gain available now. Compare the opening scores of three, four and three.',
       '贪心算法每次都选眼下增益最大的站。三个站最初的增益分别是三、四、三。']
    ],
    [
      ['Middle wins the first slot. Four homes have service, so reconsider what each end can add.',
       '第一站选中站。已经有四户能坐车了，再看看两头各能新增几户。'],
      ['West still reaches three homes, but two of them already have Middle. Only home one is new.',
       '西站仍然覆盖三户，其中两户已经有中站了。现在西站只能新增一号这一户。']
    ],
    [
      ['East adds home six. Either end breaks the tie and brings the total to five.',
       '东站只能新增六号这一户。两个站打平，选哪一个都能让总数达到五户。']
    ],
    [
      ['Now try West with East. Their two groups of three cover the whole street.',
       '现在把西站和东站配在一起。两边各覆盖三户，没有重复，六户就都能坐车了。'],
      ['The best single stop is missing from the best pair. Greedy gets five sixths here. What can it guarantee in general?',
       '单独看最好的站，反而不在最优组合里。这次贪心得到了最优值的六分之五。一般能保证多少呢？']
    ]
  ],
  p02: [[
    ['We have a finite pool and enough candidates to fill the budget. Each pick uses one slot and takes the largest remaining gain.',
     '候选项有限，数量足够填满所有名额。每选一个就用掉一个名额，每次都选剩下的选项中增益最大的。'],
    ['Normalization sets the empty score to zero. We also need to be able to score any subset.',
     '归一化要求空集得零分。我们还需要能给任意一个子集打分。'],
    ['Monotonicity lets a score stay level or rise as the selection grows. A redundant stop is fine.',
     '单调性允许增加选项后分数保持不变或者上升。多建一个没有新增覆盖的站也符合这个条件。'],
    ['Submodularity compares one candidate against two nested selections. Starting from the larger selection cannot increase its gain.',
     '次模性比较同一个候选项在两个有包含关系的集合上的增益。从较大的集合出发，增益不会更高。'],
    ['Together these conditions guarantee about sixty-three point two percent of the optimum. When the optimum is zero, compare scores directly.',
     '在这些条件下，贪心算法至少能达到最优值的大约百分之六十三点二。最优值为零时，直接比较分数就好。']
  ]],
  p03: [
    [
      ['Pause before the last slot is filled. Our gap is the optimal score minus what we have earned so far.',
       '在名额还没用完时停一下。用最优得分减去当前得分，就得到了差距。'],
      ['For each unused item, subtract the current score from the score after adding it. Call the largest difference the best gain.',
       '把每个没选过的选项分别加进去，用新得分减去当前得分。差值最大的就是这一步的最佳增益。'],
      ['After Middle the gap is two and the best gain is one. Does one pick always recover at least the gap divided by the budget?',
       '选了中站以后还差两户，最大增益是一户。每一步都能至少补上差距除以总名额数这么多吗？']
    ],
    [
      ['Imagine adding the whole optimal set to our selection. The union contains that optimum, so its score is at least as high.',
       '设想把最优方案也加进来。并集包含最优方案，根据单调性，并集的得分至少和最优值一样高。'],
      ['Subtract our starting score from both sides. The gain from the union covers at least the whole gap.',
       '两边同时减去当前得分。这样得到的并集增益，至少能补上整个差距。'],
      ['That comparison uses three stops on our street. We can score all three on paper while still building only two.',
       '在这条街上，并集有三个站。我们可以在纸上算出三站的得分，实际仍然只建两个站。']
    ],
    [
      ['Add the missing items in sequence. Each intermediate score appears once with each sign and cancels.',
       '逐个加入缺少的选项。每个中间得分都加了一次，又减了一次，正好抵消。'],
      ['Measure each gain again from the smaller, original selection. Diminishing returns makes these new estimates at least as large.',
       '把每一项都放回较小的起始集合来算。根据边际收益递减，这样估算出来的增益只会更大，或者保持不变。'],
      ['The sum is now an upper bound. Even if two stops claim the same new home, the estimate is still safe.',
       '现在得到的是一个上界。即使两个站都把同一户算作新增，也只会让上界变宽。']
    ],
    [
      ['There are at most as many terms as budget slots. Bound every term by the best current gain, which is nonnegative.',
       '求和的项数最多等于总名额数。每一项都不超过当前的最佳增益，而这个增益非负。'],
      ['Divide by the number of slots. If a gap of twelve is covered by three gains, at least one must reach four.',
       '两边除以总名额数。要靠三个增益补足十二分，其中至少有一个得达到四分。'],
      ['Greedy takes that best gain. The new gap shrinks by at least one budget share of the previous gap.',
       '贪心算法拿到的就是最佳增益。把原来的差距按总名额数平分，这一步至少能补上一份。']
    ]
  ],
  p04: [
    [
      ['Let the optimum be twenty-seven. With three slots, the first gain is at least nine.',
       '假设最优值是二十七，一共有三个名额。第一步至少能拿到九分。'],
      ['Recover exactly a third each time. The gap goes from twenty-seven to eighteen, then twelve, then eight.',
       '如果每次刚好补上当前差距的三分之一，差距就从二十七变成十八，再变成十二，最后剩八。'],
      ['The stripes show the eight missing points. The guaranteed score is nineteen out of twenty-seven.',
       '条纹部分表示还差的八分。从二十七分里扣掉八分，能保证的就是十九分。']
    ],
    [
      ['With two slots, halve the gap twice. That guarantees three quarters of the optimum.',
       '换成两个名额，每次把差距至少缩小一半。两次以后，能保证最优值的四分之三。'],
      ['On our street that means at least four and a half homes. A whole number that high must be at least five.',
       '六户的四分之三是四点五户。覆盖户数只能取整数，所以至少能覆盖五户。']
    ],
    [
      ['With five slots, each pick leaves at most four fifths of the preceding gap.',
       '有五个名额时，每选一次，剩下的差距最多是上一次的五分之四。'],
      ['Multiply four fifths by itself five times. The complement gives a score just over sixty-seven percent of the optimum.',
       '把五分之四连乘五次，再用一减去这个积。这样得到的保底比例略高于百分之六十七。']
    ],
    [
      ['Twenty picks guarantee about sixty-four point two percent. Remember that the optimum also depends on the budget.',
       '二十次选择能保证大约百分之六十四点二。请记住，预算变了，最优值也可能跟着变。'],
      ['For example, three quarters of eighty gives sixty. Nineteen twenty-sevenths of a hundred and eight gives seventy-six.',
       '举个例子，八十的四分之三是六十。一百零八的二十七分之十九是七十六。比例小了，分数却高了。']
    ]
  ],
  p05: [
    [
      ['The initial gap is the optimum. Each turn leaves at most the same fraction of the preceding gap.',
       '最初的差距等于最优值。每一步剩下的差距，占上一步差距的比例都有同一个上界。'],
      ['Multiply the remaining fraction once per pick. For two picks, at most one quarter is missing.',
       '每选一次，就乘一次这个剩余比例。选两次时，最后的差距最多是最优值的四分之一。'],
      ['With one pick greedy is exact. For every positive budget, the missing fraction is at most one over e.',
       '只有一个名额时，贪心算法就能找到最优解。对任意正整数预算，剩余差距所占的比例都不超过自然常数的倒数。'],
      ['Subtract the gap to recover the score. One minus one over e works across budgets. A known budget gives a sharper estimate.',
       '从最优值减去差距就得到了分数。用一减去自然常数的倒数，对所有预算都适用。已知预算时还可以算得更精确。']
    ],
    [
      ['At zero the exponential has height one and slope one. By convexity its tangent stays below the curve or touches it.',
       '指数函数在零点的函数值和斜率都是一。由于函数是凸的，切线始终在曲线下方，或者与曲线相切。'],
      ['Evaluate both at negative one over the budget. The tangent height is exactly the fraction we want to bound.',
       '把预算的倒数加上负号，代入曲线和切线。切线的高度正好就是我们要估计的那个比例。'],
      ['Both sides are nonnegative. Raising them to the budget power preserves the order, and the exponential becomes one over e.',
       '两边都非负，所以取相同的正整数次幂，大小关系保持不变。指数函数那一边就变成了自然常数的倒数。'],
      ['At most about thirty-six point eight percent can be missing. Our street did better than the guarantee, with five of six homes served.',
       '最终最多还差大约百分之三十六点八。回到那条街，六户里覆盖了五户，实际表现超过了保底比例。']
    ]
  ]
}
