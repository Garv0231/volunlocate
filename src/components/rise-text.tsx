/**
 * A heading whose words rise into place one after another when the page loads.
 * CSS only (see `.rise-word` in globals.css): it works without JavaScript, runs
 * once, and with reduced motion the words are simply there. The words stay real
 * text with real spaces between them, so screen readers and copy-paste see the
 * sentence unchanged.
 */
export function RiseText({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <>
      {words.map((word, i) => (
        <span key={`${i}-${word}`}>
          <span className="rise-word" style={{ "--i": i } as React.CSSProperties}>
            {word}
          </span>
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </>
  );
}
