/**
 * Pausen für lange Rechnungen. JavaScript und Oberfläche teilen sich einen Strang: Ohne Pausen würden
 * Knöpfe und Anzeige sekundenlang nicht reagieren.
 */
const SLICE_MS = 12;

let sliceStart = 0;

/** Zwischen zwei Rechenschritten aufrufen: gibt die Oberfläche frei, sobald `SLICE_MS` am Stück gerechnet wurde. */
export async function breathe(): Promise<void> {
  if (Date.now() - sliceStart < SLICE_MS) return;
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  sliceStart = Date.now();
}
