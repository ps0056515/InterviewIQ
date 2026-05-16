/** Default "add" starters per language — demo test expects stdout "3". */

export const LANGUAGE_OPTIONS = [
  { id: "python", label: "Python" },
  { id: "javascript", label: "JavaScript" },
  { id: "typescript", label: "TypeScript" },
  { id: "go", label: "Go" },
  { id: "rust", label: "Rust" },
  { id: "c", label: "C" },
  { id: "cpp", label: "C++" },
  { id: "java", label: "Java" },
  { id: "php", label: "PHP" },
  { id: "ruby", label: "Ruby" },
  { id: "csharp", label: "C#" },
];

const STARTERS = {
  python: "def add(a, b):\n    return a + b\n\nif __name__ == \"__main__\":\n    print(add(1, 2))\n",
  javascript: "function add(a, b) {\n  return a + b;\n}\nconsole.log(add(1, 2));\n",
  typescript: "function add(a: number, b: number): number {\n  return a + b;\n}\nconsole.log(add(1, 2));\n",
  go: "package main\n\nimport \"fmt\"\n\nfunc add(a, b int) int {\n\treturn a + b\n}\n\nfunc main() {\n\tfmt.Println(add(1, 2))\n}\n",
  rust: "fn add(a: i32, b: i32) -> i32 {\n    a + b\n}\n\nfn main() {\n    println!(\"{}\", add(1, 2));\n}\n",
  c: "#include <stdio.h>\n\nint add(int a, int b) {\n    return a + b;\n}\n\nint main(void) {\n    printf(\"%d\\n\", add(1, 2));\n    return 0;\n}\n",
  cpp: "#include <iostream>\n\nint add(int a, int b) {\n    return a + b;\n}\n\nint main() {\n    std::cout << add(1, 2) << std::endl;\n    return 0;\n}\n",
  java: "public class Main {\n    static int add(int a, int b) {\n        return a + b;\n    }\n    public static void main(String[] args) {\n        System.out.println(add(1, 2));\n    }\n}\n",
  php: "<?php\nfunction add($a, $b) {\n    return $a + $b;\n}\necho add(1, 2);\n",
  ruby: "def add(a, b)\n  a + b\nend\nputs add(1, 2)\n",
  csharp: "using System;\nclass Program {\n    static int Add(int a, int b) => a + b;\n    static void Main() {\n        Console.WriteLine(Add(1, 2));\n    }\n}\n",
};

export function getStarter(languageId) {
  return STARTERS[languageId] || STARTERS.python;
}