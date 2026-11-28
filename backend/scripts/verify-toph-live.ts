import { tophFetcher } from "../src/integrations/fetchers/toph";

async function main() {
  const handles = [process.argv[2] || "marufhussain745", process.argv[3] || "aniks2645"];
  for (const handle of handles) {
    console.log(`=== Toph ${handle} ===`);
    const valid = await tophFetcher.validateHandle(handle);
    console.log("validateHandle:", valid);
    if (valid) {
      const res = await tophFetcher.fetch(handle, "test");
      console.log("error:", res.error?.message ?? null);
      console.log("data:", JSON.stringify(res.data, null, 2));
    }
    console.log("");
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
