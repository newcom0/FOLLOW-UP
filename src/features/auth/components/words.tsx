/**
 * A line whose words come up one after the other (styles: .door-word in app/front-door.css). `from` and `step` in
 * milliseconds. Whole words, never letters: Arabic letters are joined. To a screen reader it is one plain line.
 */
export function Words({ text, from, step }: { text: string; from: number; step: number }) {
  return text.split(" ").map((word, i) => (
    <span key={`${i}-${word}`}>
      {i > 0 && " "}
      <span className="door-word" style={{ animationDelay: `${from + i * step}ms` }}>
        {word}
      </span>
    </span>
  ));
}
