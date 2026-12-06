export const SYSTEM_ROLES = {
  SUPER_ADMIN: 'super_admin',
  ORG_ADMIN: 'org_admin',
  TRAINER: 'trainer',
  STUDENT: 'student',
} as const;

export type SystemRole = (typeof SYSTEM_ROLES)[keyof typeof SYSTEM_ROLES];

export const DEFAULT_EXAM_DISTRIBUTION = {
  totalMarks: 100,
  questionCount: 3,
  breakdown: [
    { difficulty: 'easy', marks: 20 },
    { difficulty: 'medium', marks: 30 },
    { difficulty: 'hard', marks: 50 },
  ],
} as const;
