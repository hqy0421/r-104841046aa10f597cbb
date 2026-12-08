import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";

const directory = await mkdtemp(join(tmpdir(), "eradial-browser-"));

async function until(work, name) {
  for (let i = 0; i < 120; i++) {
    if (await work()) return;
    await delay(75);
  }
  throw new Error("Timed out: " + name);
}

async function remote(browser) {
  let startup = "";
  browser.stderr.on("data", chunk => {startup += chunk;});
  await until(() => startup.includes("DevTools listening on"), "browser opened");
  const port = /127[.]0[.]0[.]1:(\d+)\/devtools/.exec(startup)[1];
  const tabs = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
  const socket = new WebSocket(tabs.find(item => item.type === "page").webSocketDebuggerUrl);
  await once(socket, "open");
  let next = 0;
  const handlers = new Map();
  socket.addEventListener("message", event => {
    const reply = JSON.parse(event.data);
    handlers.get(reply.id)?.(reply);
  });
  function send(method, params = {}) {
    const id = ++next;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        handlers.delete(id);
        reject(new Error("Browser request timed out: " + method));
      }, 8000);
      handlers.set(id, reply => {
        clearTimeout(timer);
        handlers.delete(id);
        if (reply.error) reject(new Error(reply.error.message));
        else resolve(reply.result);
      });
      socket.send(JSON.stringify({id, method, params}));
    });
  }
  return {
    send,
    close() {socket.close();},
    async evaluate(action, ...args) {
      const payload = "(" + action.toString() + ")(..." + JSON.stringify(args) + ")";
      const reply = await send("Runtime.evaluate", {
        expression: payload, awaitPromise: true, returnByValue: true,
      });
      if (reply.exceptionDetails) {
        throw new Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
      }
      return reply.result.value;
    },
  };
}

async function release(child) {
  if (child && child.exitCode === null && child.signalCode === null) {
    const closed = once(child, "close");
    child.kill();
    await closed;
  }
}

let server;
let browser;
let page;
try {
  const {createServer} = await import("node:net");
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = "http://127.0.0.1:" + port;
  const exe = process.platform === "win32" ? "py" : "python3";
  const version = process.platform === "win32" ? ["-3.12"] : [];
  server = spawn(exe, [...version, "-B", "-m", "http.server", String(port), "--bind", "127.0.0.1"], {
    stdio: ["ignore", "ignore", "pipe"],
  });
  await until(() => fetch(origin).then(res => res.ok).catch(() => false), "static service");
  browser = spawn(process.env.CHROMIUM_BIN ?? "chromium", [
    "--headless", "--disable-gpu", "--remote-debugging-port=0",
    "--remote-debugging-address=127.0.0.1", "--window-size=1280,960",
    "--user-data-dir=" + join(directory, "profile"), "about:blank",
  ], {stdio: ["ignore", "ignore", "pipe"]});
  page = await remote(browser);
  const run = page.evaluate;
  await page.send("Page.navigate", {url: origin});
  await until(() => run(() => document.querySelector("#comparison")?.children.length === 3), "native reading");
  await run(() => {
    // 反查轴日 577，生成冻结展签。
    const axis = document.getElementById("axis");
    axis.value = "577";
    document.getElementById("axis-form").dispatchEvent(new Event("submit", { cancelable: true }));
  });
  await until(() => run(() => document.getElementById("card-status").textContent.includes("反查展签") &&
    document.getElementById("card").textContent.includes("历法依据")), "frozen reverse card");
  const beforeSwitch = await run(() => document.getElementById("card").textContent);
  await run(() => {
    // 换到棱镜历再做一次反查：已冻结的潮汐历展签不得被改写。
    document.querySelectorAll("#calendars button")[1].click();
    const axis = document.getElementById("axis");
    axis.value = "-19";
    document.getElementById("axis-form").dispatchEvent(new Event("submit", { cancelable: true }));
  });
  await until(() => run(() => document.getElementById("axis-number").textContent === "-19"), "second lookup applied to dial");
  const afterSwitch = await run(() => document.getElementById("card").textContent);
  if (afterSwitch !== beforeSwitch) throw new Error("frozen card was rewritten by another dial lookup");
  await run(() => document.getElementById("recheck").click());
  await until(() => run(() => document.getElementById("card-status").textContent.includes("复算通过")),
    "card recomputes from its own embedded evidence");
  const tampered = await run(() => {
    const pre = document.getElementById("card").textContent;
    return pre.includes("浮汐") && pre.includes("577");
  });
  if (!tampered) throw new Error("frozen card lost original input and basis after switching dials");
  await run(() => {
    const picker = document.getElementById("specimen");
    picker.value = "ER-02";
    picker.dispatchEvent(new Event("change"));
    document.getElementById("open-inscription").click();
  });
  await until(() => run(() => document.getElementById("axis-number").textContent === "577"), "native verified specimen");
  await run(() => document.getElementById("teacher-room").click());
  await until(() => run(() => document.getElementById("year-heading")?.textContent.includes("180 日")), "selected year passed to lesson desk");
  await run(() => document.querySelector('[data-key="drift"]').click());
  await until(() => run(() => document.getElementById("period-detail").textContent.includes("7 日")), "inserted length reflected");
  await run(() => document.querySelector('[data-panel="rule-room"]').click());
  await until(() => run(() => document.querySelectorAll(".cycle-year").length === 4), "actual year-cycle cards");
  await run(() => document.querySelector('[data-panel="catalog-room"]').click());
  await run(() => {
    const field = document.querySelector("#library-filter select[name=status]");
    field.value = "mismatch";
    field.dispatchEvent(new Event("input",{bubbles:true}));
    document.querySelector("#library-list button").click();
  });
  await until(() => run(() => document.getElementById("source-verdict").textContent.includes("-19")), "native mismatch evidence");
  await run(() => document.getElementById("source-to-draft").click());
  await until(() => run(() => document.querySelector('#exercise-form [name=raw]')?.value.includes("prism")), "native source carried to editor");
  await run(() => {
    document.getElementById("commit-exercise").click();
    const form = document.getElementById("lesson-form");
    form.elements.title.value = "跨纪元课堂";
    form.querySelector('button[type=submit]').click();
  });
  await until(() => run(() => document.getElementById("edit-picker").options.length === 2), "draft saved");
  await run(() => {
    document.querySelector('[data-panel="projector"]').click();
    const form = document.getElementById("talk-form");
    form.elements.lesson.selectedIndex = 1;
    form.querySelector("button").click();
  });
  await until(() => run(() => !document.getElementById("projection").hidden && document.getElementById("talk-answer").hidden), "conditional presentation reveal");
  await run(() => document.getElementById("talk-reveal").click());
  await until(() => run(() => document.getElementById("talk-links").children.length === 2), "reveal links back to native witness dates");
  await run(() => {
    document.querySelector('[data-panel="learner"]').click();
    const start = document.getElementById("start-form");
    start.elements.lesson.selectedIndex = 1;
    start.elements.student.value = "实训观众";
    start.querySelector("button").click();
    const form = document.getElementById("answer-form");
    form.elements.answer.value = "mismatch";
    form.querySelector("button").click();
  });
  await until(() => run(() => document.getElementById("feedback-heading").textContent === "正确"), "answered using real calendar");
  await page.send("Page.reload");
  await until(() => run(() => document.getElementById("attempt-recovery")?.textContent.includes("实训观众")), "recover unfinished draft");
  await run(() => {
    document.querySelector('[data-panel="learner"]').click();
    document.getElementById("resume-attempt").click();
    document.getElementById("continue").click();
    document.getElementById("record-run").click();
  });
  await until(() => run(() => document.getElementById("status").textContent.includes("作答已保存")), "archived student exercise");
  await run(() => {
    document.querySelector('[data-panel="cohorts"]').click();
  });
  await until(() => run(() => document.getElementById("cohort-top").textContent.includes("1 份作答")), "actual cohort appears");
  await run(() => {
    document.querySelector('[data-panel="archives"]').click();
    document.querySelector("#past button").click();
  });
  await until(() => run(() => document.getElementById("run-info").textContent.includes("答对 1 / 1")), "archived answer rechecked");
  console.log("ERadial browser PASS: original specimen, real year and cycle, source to lesson, projector, result recovery and cohort.");
} catch (error) {
  if (page) console.error(await page.evaluate(() => document.body.innerText));
  throw error;
} finally {
  page?.close();
  await release(browser);
  await release(server);
  await rm(directory, {recursive: true, force: true, maxRetries: 10, retryDelay: 150});
}

