import {
  CODE_ALPHABET,
  CODE_LENGTH,
  CODE_PATTERN,
  CodeGenerator,
} from './code-generator';

describe('CodeGenerator', () => {
  const generator = new CodeGenerator();

  it('generates base62 codes of the default length', () => {
    const code = generator.generate();

    expect(code).toHaveLength(CODE_LENGTH);
    expect([...code].every((char) => CODE_ALPHABET.includes(char))).toBe(true);
    expect(CODE_PATTERN.test(code)).toBe(true);
  });

  it('does not repeat codes in a large sample', () => {
    const sample = new Set(
      Array.from({ length: 10_000 }, () => generator.generate()),
    );

    expect(sample.size).toBe(10_000);
  });

  it('cannot collide with static files: their names are not valid codes', () => {
    for (const file of ['index.html', 'app.js', 'styles.css', 'favicon.svg']) {
      expect(CODE_PATTERN.test(file)).toBe(false);
    }
  });
});
