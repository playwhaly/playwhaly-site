// /backlog: static public/backlog.html with its data pre-rendered into the HTML (see lib/hub-ssr.js).
import { serveHub } from "./lib/hub-ssr.js";

export const onRequest = (context) => serveHub(context, "backlog");
