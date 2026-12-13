import { createPremaDb } from "./db.js";
import { createApp } from "./app.js";

const port = Number(process.env.PORT || 3000);
const db = createPremaDb();
const app = createApp({ db });

const server = app.listen(port, () => {
  console.log(`Prema Connect listening on http://localhost:${port}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
