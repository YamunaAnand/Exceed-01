import type { ProblemTestCase } from './schema.ts';

export interface SeedProblem {
  slug: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  topic: string;
  description: string;
  starterCode: string;
  testCases: ProblemTestCase[];
}

export const DEFAULT_JAVA_STARTER = `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        // Read from standard input and print output to System.out
    }
}`;

export const INITIAL_JAVA_PROBLEMS: SeedProblem[] = [
  {
    slug: 'two-sum-indices',
    title: 'Two Sum Indices',
    difficulty: 'Easy',
    topic: 'Arrays & Hashing',
    description: `Given an integer array of length N and a target integer T, find the 0-based indices i and j (with i < j) such that nums[i] + nums[j] == T.

Input Format:
- First line: two integers N and T
- Second line: N space-separated integers

Output Format:
- Two space-separated integers: i j

Constraints:
- 2 <= N <= 10^4
- Exactly one valid pair exists for every test case.`,
    starterCode: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        int target = sc.nextInt();
        int[] nums = new int[n];
        for (int i = 0; i < n; i++) {
            nums[i] = sc.nextInt();
        }
        // Print the two 0-based indices separated by a space
    }
}`,
    testCases: [
      { input: '4 9\n2 7 11 15\n', expectedOutput: '0 1', isHidden: false },
      { input: '3 6\n3 2 4\n', expectedOutput: '1 2', isHidden: false },
      { input: '2 6\n3 3\n', expectedOutput: '0 1', isHidden: true },
      { input: '5 -3\n4 -7 1 9 2\n', expectedOutput: '0 1', isHidden: true },
    ],
  },
  {
    slug: 'palindrome-sentinel',
    title: 'Palindrome Sentinel',
    difficulty: 'Easy',
    topic: 'Strings',
    description: `Determine whether a given string S is a palindrome when considering only alphanumeric characters and ignoring letter case.

Input Format:
- A single line containing string S.

Output Format:
- Print YES if S is a palindrome, otherwise print NO.

Constraints:
- 1 <= S.length() <= 10^5`,
    starterCode: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        String line = sc.nextLine();
        // Print YES or NO
    }
}`,
    testCases: [
      { input: 'A man, a plan, a canal: Panama\n', expectedOutput: 'YES', isHidden: false },
      { input: 'race a car\n', expectedOutput: 'NO', isHidden: false },
      { input: '0P\n', expectedOutput: 'NO', isHidden: true },
      { input: 'Madam, in Eden, I am Adam\n', expectedOutput: 'YES', isHidden: true },
      { input: 'Able was I ere I saw Elba\n', expectedOutput: 'YES', isHidden: true },
    ],
  },
  {
    slug: 'factorial-modulo-orbit',
    title: 'Factorial Modulo Orbit',
    difficulty: 'Easy',
    topic: 'Math & Loops',
    description: `Compute N! modulo 1,000,000,007 for a non-negative integer N.

Input Format:
- A single integer N.

Output Format:
- A single integer representing (N! mod 1000000007).

Constraints:
- 0 <= N <= 10^5`,
    starterCode: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        // Compute (n! % 1000000007)
    }
}`,
    testCases: [
      { input: '5\n', expectedOutput: '120', isHidden: false },
      { input: '0\n', expectedOutput: '1', isHidden: false },
      { input: '12\n', expectedOutput: '479001600', isHidden: true },
      { input: '20\n', expectedOutput: '146326063', isHidden: true },
    ],
  },
  {
    slug: 'balanced-brackets',
    title: 'Balanced Brackets',
    difficulty: 'Medium',
    topic: 'Stacks',
    description: `Given a bracket sequence containing only '(', ')', '{', '}', '[', and ']', determine whether every opening bracket is closed in the correct order.

Input Format:
- A single line string S of bracket characters.

Output Format:
- Print VALID if balanced, otherwise INVALID.

Constraints:
- 1 <= S.length() <= 10^4`,
    starterCode: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        String s = sc.next();
        // Print VALID or INVALID
    }
}`,
    testCases: [
      { input: '({[]})\n', expectedOutput: 'VALID', isHidden: false },
      { input: '([)]\n', expectedOutput: 'INVALID', isHidden: false },
      { input: '((()))[]{}\n', expectedOutput: 'VALID', isHidden: true },
      { input: '[\n', expectedOutput: 'INVALID', isHidden: true },
    ],
  },
  {
    slug: 'binary-search-constellation',
    title: 'Binary Search Constellation',
    difficulty: 'Medium',
    topic: 'Binary Search',
    description: `Given a strictly increasing sorted array of N integers and a query integer K, return the 0-based index of K in the array, or -1 if K is not present.

Input Format:
- First line: two integers N and K
- Second line: N space-separated sorted integers

Output Format:
- Single integer: the 0-based index of K, or -1.

Constraints:
- 1 <= N <= 10^5`,
    starterCode: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        int k = sc.nextInt();
        int[] arr = new int[n];
        for (int i = 0; i < n; i++) {
            arr[i] = sc.nextInt();
        }
        // Binary search for k and print index or -1
    }
}`,
    testCases: [
      { input: '6 9\n-1 0 3 5 9 12\n', expectedOutput: '4', isHidden: false },
      { input: '6 2\n-1 0 3 5 9 12\n', expectedOutput: '-1', isHidden: false },
      { input: '1 7\n7\n', expectedOutput: '0', isHidden: true },
      { input: '5 100\n10 20 30 40 50\n', expectedOutput: '-1', isHidden: true },
    ],
  },
];
