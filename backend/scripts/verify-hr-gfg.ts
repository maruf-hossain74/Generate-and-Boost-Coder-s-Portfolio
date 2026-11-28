import { hackerRankFetcher } from "../src/integrations/fetchers/hackerrank";
import { geeksforGeeksFetcher } from "../src/integrations/fetchers/geeksforgeeks";

async function main() {
  const hrHandle = process.argv[2] || "marufhussain745";
  const gfgHandle = process.argv[3] || "marufhusqe3f";

  console.log("=== HackerRank", hrHandle, "===");
  const hrValid = await hackerRankFetcher.validateHandle(hrHandle);
  console.log("validateHandle:", hrValid);
  if (hrValid) {
    const hr = await hackerRankFetcher.fetch(hrHandle, "test");
    console.log("error:", hr.error?.message ?? null);
    console.log("data:", JSON.stringify(hr.data, null, 2));
  }

  console.log("\n=== GeeksforGeeks", gfgHandle, "===");
  const gfgValid = await geeksforGeeksFetcher.validateHandle(gfgHandle);
  console.log("validateHandle:", gfgValid);
  if (gfgValid) {
    const gfg = await geeksforGeeksFetcher.fetch(gfgHandle, "test");
    console.log("error:", gfg.error?.message ?? null);
    console.log("data:", JSON.stringify(gfg.data, null, 2));
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
