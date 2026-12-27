import { readFileSync, writeFileSync } from "node:fs";
const read = (file) => readFileSync("dist/" + file, "utf8");
const html = read("index.html")
  .replace(
    /<script type="module" crossorigin src="([^"]+)"><\/script>/,
    (_, file) =>
      '<script type="module">' +
      read(file).replaceAll("</script", "<\\/script") +
      "</script>",
  )
  .replace(
    /<link rel="stylesheet" crossorigin href="([^"]+)">/,
    (_, file) => "<style>" + read(file) + "</style>",
  );
writeFileSync("dist/Bloom.html", html);
