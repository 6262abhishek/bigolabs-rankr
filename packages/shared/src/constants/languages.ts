export const SUPPORTED_LANGUAGES = [
  { id: 'c', label: 'C (GCC)', judge0Id: 50, monacoId: 'c' },
  { id: 'cpp', label: 'C++ (G++)', judge0Id: 54, monacoId: 'cpp' },
  { id: 'java', label: 'Java (OpenJDK)', judge0Id: 62, monacoId: 'java' },
  { id: 'python', label: 'Python 3', judge0Id: 71, monacoId: 'python' },
  { id: 'javascript', label: 'JavaScript (Node.js)', judge0Id: 63, monacoId: 'javascript' },
] as const;

export type SupportedLanguageId = (typeof SUPPORTED_LANGUAGES)[number]['id'];
