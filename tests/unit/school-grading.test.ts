import { describe, expect, it } from 'vitest'
import {
  aggregateSubjects,
  attendancePercent,
  gradeSubject,
  rankByAverage,
  resolveBand,
  roundTo,
  toPercentage,
} from '#/server/school/grading-engine'
import type { GradingScaleConfig } from '#/server/school/grading-engine'

// Grading engine: percentage → band/GPA resolution, weighted aggregation, and
// report-card ranking.

const scale: GradingScaleConfig = {
  passMark: 50,
  decimalPlaces: 2,
  roundingMode: 'half_up',
  bands: [
    {
      gradeLabel: 'A',
      minPercent: 90,
      maxPercent: 100,
      gpaPoint: 4,
      isPassing: true,
    },
    {
      gradeLabel: 'B',
      minPercent: 80,
      maxPercent: 89.99,
      gpaPoint: 3,
      isPassing: true,
    },
    {
      gradeLabel: 'C',
      minPercent: 50,
      maxPercent: 79.99,
      gpaPoint: 2,
      isPassing: true,
    },
    {
      gradeLabel: 'F',
      minPercent: 0,
      maxPercent: 49.99,
      gpaPoint: 0,
      isPassing: false,
    },
  ],
}

describe('roundTo', () => {
  it('rounds half up by default', () => {
    expect(roundTo(2.345, 2)).toBe(2.35)
    expect(roundTo(2.344, 2)).toBe(2.34)
  })

  it('honours floor and ceil modes', () => {
    expect(roundTo(2.349, 2, 'floor')).toBe(2.34)
    expect(roundTo(2.341, 2, 'ceil')).toBe(2.35)
  })
})

describe('toPercentage', () => {
  it('computes a percentage to the configured precision', () => {
    expect(toPercentage(45, 60)).toBe(75)
    expect(toPercentage(1, 3, 2)).toBe(33.33)
  })

  it('treats a missing mark or zero maximum as 0 rather than NaN', () => {
    expect(toPercentage(null, 100)).toBe(0)
    expect(toPercentage(10, 0)).toBe(0)
  })
})

describe('resolveBand', () => {
  it('matches inclusively on both ends', () => {
    expect(resolveBand(90, scale.bands)?.gradeLabel).toBe('A')
    expect(resolveBand(100, scale.bands)?.gradeLabel).toBe('A')
    expect(resolveBand(0, scale.bands)?.gradeLabel).toBe('F')
  })

  it('prefers the highest band when tenant bands overlap', () => {
    const overlapping = [
      {
        gradeLabel: 'LOW',
        minPercent: 40,
        maxPercent: 60,
        gpaPoint: 1,
        isPassing: false,
      },
      {
        gradeLabel: 'HIGH',
        minPercent: 55,
        maxPercent: 70,
        gpaPoint: 2,
        isPassing: true,
      },
    ]

    expect(resolveBand(58, overlapping)?.gradeLabel).toBe('HIGH')
  })

  it('returns null when no band covers the percentage', () => {
    expect(resolveBand(50, [])).toBeNull()
  })
})

describe('gradeSubject', () => {
  it('resolves the band label, GPA point, and pass verdict', () => {
    const graded = gradeSubject(
      {
        subjectId: 's1',
        subjectName: 'Maths',
        maxMark: 100,
        obtainedMark: 85,
        weightPercent: 100,
      },
      scale,
    )

    expect(graded.percentage).toBe(85)
    expect(graded.gradeLabel).toBe('B')
    expect(graded.gpaPoint).toBe(3)
    expect(graded.isPassing).toBe(true)
  })

  it('scores an absent student as zero and fails them', () => {
    const graded = gradeSubject(
      {
        subjectId: 's1',
        subjectName: 'Maths',
        maxMark: 100,
        obtainedMark: 90,
        weightPercent: 100,
        isAbsent: true,
      },
      scale,
    )

    expect(graded.percentage).toBe(0)
    expect(graded.isPassing).toBe(false)
  })

  it('falls back to the scale pass mark when no band matches', () => {
    const bandless: GradingScaleConfig = { ...scale, bands: [] }
    const pass = gradeSubject(
      {
        subjectId: 's',
        subjectName: 'S',
        maxMark: 100,
        obtainedMark: 50,
        weightPercent: 100,
      },
      bandless,
    )
    const fail = gradeSubject(
      {
        subjectId: 's',
        subjectName: 'S',
        maxMark: 100,
        obtainedMark: 49,
        weightPercent: 100,
      },
      bandless,
    )

    expect(pass.isPassing).toBe(true)
    expect(fail.isPassing).toBe(false)
  })
})

describe('aggregateSubjects', () => {
  it('totals marks and derives the average, GPA, and pass counts', () => {
    const result = aggregateSubjects(
      [
        {
          subjectId: 'a',
          subjectName: 'A',
          maxMark: 100,
          obtainedMark: 90,
          weightPercent: 100,
        },
        {
          subjectId: 'b',
          subjectName: 'B',
          maxMark: 100,
          obtainedMark: 70,
          weightPercent: 100,
        },
      ],
      scale,
    )

    expect(result.totalMax).toBe(200)
    expect(result.totalObtained).toBe(160)
    expect(result.averagePercent).toBe(80)
    expect(result.gradeLabel).toBe('B')
    expect(result.gpa).toBe(3)
    expect(result.subjectsPassed).toBe(2)
    expect(result.subjectsFailed).toBe(0)
    expect(result.isPassing).toBe(true)
  })

  it('applies subject weighting to the aggregate', () => {
    const result = aggregateSubjects(
      [
        {
          subjectId: 'a',
          subjectName: 'A',
          maxMark: 100,
          obtainedMark: 100,
          weightPercent: 50,
        },
        {
          subjectId: 'b',
          subjectName: 'B',
          maxMark: 100,
          obtainedMark: 0,
          weightPercent: 50,
        },
      ],
      scale,
    )

    // Both subjects contribute half their marks: 50 of 100.
    expect(result.totalMax).toBe(100)
    expect(result.totalObtained).toBe(50)
    expect(result.averagePercent).toBe(50)
  })

  it('excludes exempt subjects from the average and the failure count', () => {
    const result = aggregateSubjects(
      [
        {
          subjectId: 'a',
          subjectName: 'A',
          maxMark: 100,
          obtainedMark: 90,
          weightPercent: 100,
        },
        {
          subjectId: 'b',
          subjectName: 'B',
          maxMark: 100,
          obtainedMark: 0,
          weightPercent: 100,
          isExempt: true,
        },
      ],
      scale,
    )

    expect(result.totalMax).toBe(100)
    expect(result.averagePercent).toBe(90)
    expect(result.subjectsFailed).toBe(0)
  })

  it('fails the aggregate when any counted subject fails, even on a good average', () => {
    const result = aggregateSubjects(
      [
        {
          subjectId: 'a',
          subjectName: 'A',
          maxMark: 100,
          obtainedMark: 100,
          weightPercent: 100,
        },
        {
          subjectId: 'b',
          subjectName: 'B',
          maxMark: 100,
          obtainedMark: 40,
          weightPercent: 100,
        },
      ],
      scale,
    )

    expect(result.averagePercent).toBe(70)
    expect(result.subjectsFailed).toBe(1)
    expect(result.isPassing).toBe(false)
  })
})

describe('rankByAverage', () => {
  it('assigns dense ranks so ties share a position', () => {
    const ranks = rankByAverage([
      { id: 'a', averagePercent: 90 },
      { id: 'b', averagePercent: 80 },
      { id: 'c', averagePercent: 80 },
      { id: 'd', averagePercent: 70 },
    ])

    expect(ranks).toEqual([
      { id: 'a', rankInSection: 1 },
      { id: 'b', rankInSection: 2 },
      { id: 'c', rankInSection: 2 },
      { id: 'd', rankInSection: 3 },
    ])
  })

  it('returns an empty list for an empty cohort', () => {
    expect(rankByAverage([])).toEqual([])
  })
})

describe('attendancePercent', () => {
  it('counts late and excused days as attended', () => {
    expect(
      attendancePercent({ present: 8, late: 1, excused: 1, absent: 0 }),
    ).toBe(100)
    expect(
      attendancePercent({ present: 7, late: 0, excused: 0, absent: 3 }),
    ).toBe(70)
  })

  it('returns 0 when nothing has been marked', () => {
    expect(
      attendancePercent({ present: 0, late: 0, excused: 0, absent: 0 }),
    ).toBe(0)
  })
})
