const fs = require('fs');
const path = require('path');
const { createWorker } = require('./ocr/node_modules/tesseract.js');

const root = __dirname;
const framesDir = path.join(root, 'frames');
const output = path.join(root, 'ocr.jsonl');
const names = fs.readdirSync(framesDir).filter((name) => /^frame_\d+\.jpg$/.test(name)).sort();
const done = new Set();
if (fs.existsSync(output)) {
  for (const line of fs.readFileSync(output, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const item = JSON.parse(line);
      done.add(item.frame);
    } catch {}
  }
}
const stream = fs.createWriteStream(output, { flags: 'a', encoding: 'utf8' });

(async () => {
  const worker = await createWorker('eng');
  let processed = 0;
  for (const name of names) {
    const frame = Number(name.match(/\d+/)[0]);
    if (done.has(frame)) continue;
    const file = path.join(framesDir, name);
    const { data } = await worker.recognize(file);
    const record = {
      frame,
      second: frame - 1,
      time: `${String(Math.floor((frame - 1) / 60)).padStart(2, '0')}:${String((frame - 1) % 60).padStart(2, '0')}`,
      confidence: data.confidence,
      text: data.text.replace(/\r/g, '').trim(),
    };
    stream.write(JSON.stringify(record) + '\n');
    processed += 1;
    if (processed % 10 === 0) console.log(`OCR ${processed}/${names.length - done.size} frame ${frame} (${record.time})`);
  }
  stream.end();
  await worker.terminate();
  console.log('OCR complete');
})().catch((error) => {
  console.error(error);
  stream.end();
  process.exit(1);
});
