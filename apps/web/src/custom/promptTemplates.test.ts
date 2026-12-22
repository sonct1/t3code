import { describe, expect, it } from "vite-plus/test";
import {
  expandPromptTemplate,
  parseMarkdownTemplate,
  parseTemplateArgs,
  serializeMarkdownTemplate,
} from "./promptTemplates";

describe("parseTemplateArgs", () => {
  it("handles shell-like quoting and apostrophes inside words", () => {
    expect(parseTemplateArgs('concurrency "API compatibility" doesn\'t')).toEqual([
      "concurrency",
      "API compatibility",
      "doesn't",
    ]);
  });

  it("handles escaped quotes inside quoted strings", () => {
    expect(parseTemplateArgs('"the \\"fast\\" path" next')).toEqual(['the "fast" path', "next"]);
  });

  it("keeps unclosed quotes as literal text", () => {
    expect(parseTemplateArgs('"unclosed next')).toEqual(['"unclosed', "next"]);
  });
});

describe("expandPromptTemplate", () => {
  it("expands positional args, defaults, $@ and $ARGUMENTS", () => {
    expect(
      expandPromptTemplate(
        "Focus on ${1:-correctness, security}. All: $@ / $ARGUMENTS",
        "",
      ),
    ).toBe("Focus on correctness, security. All:  / ");

    expect(
      expandPromptTemplate(
        "Review $1 focusing on ${2:-security}. Rest: ${@:2}",
        'auth.ts "rate limiting" logging',
      ),
    ).toBe("Review auth.ts focusing on rate limiting. Rest: rate limiting logging");
  });

  it("supports ${@:N:L} slices and ${@:-default}", () => {
    expect(expandPromptTemplate("Slice: ${@:2:2} | All: ${@:-none}", "a b c d")).toBe(
      "Slice: b c | All: a b c d",
    );
    expect(expandPromptTemplate("All: ${@:-none}", "")).toBe("All: none");
  });

  it("strips {{cursor}} markers cleanly", () => {
    expect(expandPromptTemplate("Hello {{cursor}} $1", "world")).toBe("Hello  world");
  });
});

describe("parseMarkdownTemplate / serializeMarkdownTemplate", () => {
  it("parses Pi YAML frontmatter and derives filename as command name", () => {
    const md = [
      "---",
      "description: Review staged git changes",
      'argument-hint: "[focus]"',
      "tags: [git, review]",
      "---",
      "Review staged changes. Focus on ${1:-correctness}.",
    ].join("\n");

    const parsed = parseMarkdownTemplate("/home/user/.pi/agent/prompts/review.md", md);
    expect(parsed.name).toBe("review");
    expect(parsed.description).toBe("Review staged git changes");
    expect(parsed.argumentHint).toBe("[focus]");
    expect(parsed.tags).toEqual(["git", "review"]);
    expect(parsed.body).toBe("Review staged changes. Focus on ${1:-correctness}.");

    const roundTrip = parseMarkdownTemplate("review.md", serializeMarkdownTemplate(parsed));
    expect(roundTrip.description).toBe(parsed.description);
    expect(roundTrip.argumentHint).toBe(parsed.argumentHint);
    expect(roundTrip.tags).toEqual(parsed.tags);
    expect(roundTrip.body).toBe(parsed.body);
  });
});
