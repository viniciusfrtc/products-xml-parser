import { ONE_MB } from "./constants";

function prettyPrint(batch: string, batchNum: number) {
  const products = JSON.parse(batch);
  const batchSize = Buffer.byteLength(batch, "utf8");
  const size = batchSize / ONE_MB;

  console.log(`\x1b[1mReceived batch${String(batchNum).padStart(4)}\x1b[22m`);
  console.log(`Size: ${size.toFixed(4).padStart(10)}MB`);
  console.log(`Products: ${String(products.length).padStart(8)}`);
  console.log("\n");
}

export default function ExternalService() {
  let batchNum = 0;

  return {
    call(batch: string) {
      batchNum += 1;
      prettyPrint(batch, batchNum);
    },
  };
}
