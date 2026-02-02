import js from "@eslint/js";
import typescript from "typescript-eslint";
import prettier from "eslint-config-prettier";

export default [
  js.configs.recommended,
  ...typescript.configs.recommended,
  prettier,
];
