export const hgFuzzy: {
  matchAndRank(query: string, paths: string[]): number[];
  searchLine(line: string, query: string): [number, number][];
};
