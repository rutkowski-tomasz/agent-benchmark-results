// The results page: one test, or all of them together once there are several.
import { SOURCES, agreed, duelOf, inWords, influenced, judgeModels, load, majority, modelNames, names, setups } from "./data.js";
import { bars, dollars, minutes, percent, plot, slopes, unbeaten } from "./charts.js";
import { Viewer, fades, fileOf, make, withNames } from "./viewer.js";

const page = document.querySelector("#page");
const tasks = await Promise.all(names.map(load));
const wanted = new URLSearchParams(location.search).get("test");
const task = tasks.length === 1 ? tasks[0] : tasks.find((t) => t.folder === wanted);
const is_narrow = matchMedia("(max-width: 760px)").matches; // There the two stand one above the other, but for a tall video.
/** Comparisons won, one that both won as a half. */
const inPoints = (value) => `${Math.floor(value) || (value % 1 ? "" : 0)}${value % 1 ? "½" : ""}`;
const inText = (a) => (a.isOurs ? "our own work" : a.short.replace(",", ""));
const list = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);
const capital = (text) => text.replace(/^./, (letter) => letter.toUpperCase());

/** The result that scored highest in a test, or all that share its first place. */
function bestOf({ agents }, who) {
	const seen = agents.filter((a) => !a.isOurs && a.score[who].count), top = Math.max(...seen.map((a) => a.score[who].share));
	return seen.filter((a) => a.score[who].share === top);
}

/** A part of the page, with its link at the top. */
function section(id, link, title, ...children) {
	const made = make("section", { id }, make("div", { className: "heading" }, make("h2", {}, title)), ...children);
	page.append(made);
	document.querySelector("#sections").append(make("a", { href: `#${id}` }, link));
	return made;
}
const lead = (text) => make("p", { className: "lead" }, text);
/** Buttons of which one is chosen. */
function choice(label, options, chosen, pick) {
	const box = make("div", { className: "choice", role: "group", ariaLabel: label });
	box.append(...options.map(([value, text]) => make("button", { textContent: text, value, ariaPressed: String(value === chosen), onclick: () => { for (const b of box.children) b.ariaPressed = String(b.value === value); pick(value); } })));
	fades(box);
	return box;
}
/** Draws now, and again when the window's width changes. */
function drawn(draw) {
	let width = innerWidth;
	draw();
	addEventListener("resize", () => { if (width !== innerWidth) { width = innerWidth; draw(); } });
}

if (tasks.length > 1) document.querySelector("#tests").append(...[["", "All tests"], ...tasks.map((t) => [t.folder, t.label])].map(([folder, text]) => make("a", { href: folder ? `?test=${encodeURIComponent(folder)}` : "./", textContent: text, ...(folder === (task?.folder ?? "") ? { ariaCurrent: "page" } : {}) })));
document.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" });
fades(document.querySelector("#tests"), document.querySelector("#sections"));
if (task) showTest();
else if (tasks.length) showAll();
else page.append(make("section", { className: "stage all", id: "stage" }, make("h1", {}, "The agents are at work"), lead("Each has five big jobs in our game and up to three hours for each. The first results appear here when they are done.")));
document.querySelector("main").style.setProperty("--top", `${document.querySelector(".top").offsetHeight}px`);
const links = [...document.querySelectorAll("#sections a")];
const watcher = new IntersectionObserver((seen) => { for (const { target, isIntersecting } of seen) links.find((a) => a.hash === `#${target.id}`)?.classList.toggle("here", isIntersecting); }, { rootMargin: "-40% 0px -59% 0px" }); // What crosses a line in the window's upper half.
for (const part of page.children) watcher.observe(part);
if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();

/** How one looks in a row. */
function mark(t, a) {
	return make("img", { src: `${t.folder}/${a.id}/mark.webp`, className: t.views[0].is_tall ? "tall" : "", alt: "", loading: "lazy", onerror: (e) => { e.target.style.visibility = "hidden"; } }); // One whose work does not run has none.
}

function showTest() {
	document.title = `${task.label} – Agent benchmark`;
	const { agents, by, sources } = task;
	const best = (who) => list(bestOf(task, who).map((a) => `${a.model_label}'s ${a.stage} result`));

	// The stage: two results at once. The address holds what is on it, so that a comparison can be sent.
	const asked = new URLSearchParams(location.search);
	const known = (id) => (by[id] ? id : undefined);
	const first = agents.find((a) => !a.isOurs && a.stage === "final") ?? agents.find((a) => !a.isOurs);
	const stage = {
		left: known(asked.get("left")) ?? first.id,
		right: known(asked.get("right")) ?? (agents.find((a) => !a.isOurs && a.way !== first.way && a.stage === first.stage) ?? agents.find((a) => a !== first)).id,
		view: task.views.find((v) => v.name === asked.get("view")) ?? task.views[0],
		is_over: asked.has("over"),
	};
	if (stage.left === stage.right) stage.right = agents.find((a) => a.id !== stage.left).id;
	const has = (who) => sources.includes(who);
	const winner = has("human") && has("judges") && best("human") !== best("judges") ? `A person liked ${best("human")} best, AI judges ${best("judges")}.` : sources[0] === "checks" ? `${best("checks")} passed the most checks.` : `${has("human") && has("judges") ? "A person and AI judges" : has("human") ? "A person" : "AI judges"} liked ${best(sources[0])} best.`;
	const box = make("div", { tabIndex: 0, ariaLabel: "The two results" });
	const viewer = new Viewer(box, (side, view) => `${task.folder}/${side}/${fileOf(view)}`);
	const left = make("div", { className: "side" }), right = make("div", { className: "side" }), verdict = make("p", { className: "verdict" }), row = make("div", { className: "row" });
	const views = choice("View", task.views.map((v) => [v.name, v.label]), stage.view.name, (name) => put({ view: task.views.find((v) => v.name === name) }));
	views.hidden = task.views.length < 2;
	const over = choice("How to compare", [["", "Side by side"], ["over", "One over the other"]], stage.is_over ? "over" : "", (value) => put({ is_over: Boolean(value) }));
	page.append(make("section", { className: "stage", id: "stage" },
		make("h1", {}, task.title), make("p", { className: "lead" }, make("strong", {}, winner), ` ${task.about}`), make("details", { className: "asked" }, make("summary", {}, "Read the message they got"), make("p", {}, `“${task.prompt}”`)),
		make("div", { className: "tools" }, views, over), make("div", { className: "floor" }, box, make("div", { className: "sides" }, left, verdict, right)), make("p", { className: "order" }, `Best first, by ${{ human: "the person's votes", judges: "the AI judges", checks: "the checks passed" }[sources[0]]}${sources[0] === "checks" ? "" : ". 5/6: won 5 of its 6 comparisons"}`), row));
	fades(row);

	function facts(id) {
		const a = by[id];
		const said = sources.filter((who) => a.score[who].count).map((who) => { const { points, count } = a.score[who]; return who === "checks" ? `passed ${points} of ${count} checks` : `${inPoints(points)} of ${count} by ${who === "human" ? "the person" : "AI judges"}`; });
		return [a.isOurs ? "Made by us before, over many rounds" : `${dollars(a.price_usd)}, ${minutes(a.minutes)}${a.stage === "first" ? ", when it said it was done" : `, asked ${a.turn_count === 2 ? "once" : `${a.turn_count - 1} times`} to make it better`}`, `${sources[0] === "checks" ? "" : "Won "}${said.join(", ")}`.replace(/^passed/, "Passed")];
	}
	/** Puts something else on the stage. One already on the other side changes places with it. */
	function put(change, is_far = false) {
		if (change.left && change.left === stage.right && !change.right) change.right = stage.left;
		if (change.right && change.right === stage.left && !change.left) change.left = stage.right;
		Object.assign(stage, change);
		for (const button of views.children) button.ariaPressed = String(button.value === stage.view.name);
		const { left: a, right: b } = stage;
		const duel = duelOf(task, a, b);
		for (const [where, id] of [[left, a], [right, b]]) {
			const side = where === left ? "left" : "right";
			const select = make("select", { ariaLabel: `Result on the ${side}` }, ...agents.map((o) => new Option(is_narrow ? o.short : o.label, o.id, false, o.id === id)));
			select.addEventListener("change", () => put({ [side]: select.value }));
			where.replaceChildren(select, ...facts(id).map((text) => make("p", {}, text)));
			where.classList.toggle("picked", duel?.human === id);
		}
		verdict.replaceChildren(...(duel ? saying(duel) : []), ...(duel?.judges.length ? [make("a", { href: "#duels" }, "Read why")] : []));
		for (const tile of row.children) for (const button of tile.querySelectorAll("button")) button.ariaPressed = String(stage[button.value] === tile.dataset.id);
		viewer.show(stage.view, [a, b], stage.is_over).then(() => { for (const [i, pane] of box.querySelectorAll(".pane").entries()) pane.classList.toggle("picked", duel?.human === [a, b][i]); });
		const address = new URLSearchParams({ ...(tasks.length > 1 ? { test: task.folder } : {}), left: a, right: b, view: stage.view.name, ...(stage.is_over ? { over: "" } : {}) });
		history.replaceState(null, "", `?${address}${location.hash}`);
		showWords?.();
		if (is_far) document.querySelector("#stage").scrollIntoView();
	}
	function saying(duel) {
		const said = [];
		if (duel.human) said.push(make("span", { className: "person" }, duel.human === "same" ? "The person could not choose" : `The person picked ${inText(by[duel.human])}`));
		if (duel.judges.length) {
			const most = majority(duel);
			said.push(make("span", {}, most === "same" ? "The AI judges did not agree" : `${duel.judges.filter((j) => j.winner === most).length} of ${duel.judges.length} AI judges picked ${inText(by[most])}`));
		}
		return said;
	}
	const tile = (id, picture) => {
		const made = make("div", { className: "tile" }, picture, make("span", { className: "name" }, make("b", {}, `${by[id].place}`), by[id].short), make("span", { className: "marks" }, sources.filter((who) => by[id].score[who].count).map((who) => `${{ human: "Person", judges: "AI", checks: "Checks" }[who]} ${inPoints(by[id].score[who].points)}/${by[id].score[who].count}`).join(", ")), make("span", { className: "where" }, ...["left", "right"].map((side) => make("button", { value: side, textContent: is_narrow && !task.views[0].is_tall ? { left: "Top", right: "Bottom" }[side] : capital(side), ariaLabel: `Put ${by[id].label} on the ${side}`, onclick: () => put({ [side]: id }) }))));
		made.dataset.id = id;
		return made;
	};
	row.append(...agents.map((a) => tile(a.id, mark(task, a))));
	showWorth([task], (s) => put({ left: agents.find((a) => a.setup === s.id).id }, true));

	const seen = agents.filter((a) => a.score.human.count); // A person votes among the final results alone.
	if (seen.length > 2 && has("judges")) {
		const apart = seen.toSorted((a, b) => Math.abs(b.score.human.share - b.score.judges.share) - Math.abs(a.score.human.share - a.score.judges.share)).slice(0, 2);
		const chart = make("div", { className: "chart" });
		section("judges", "Judges", "The person and the AI judges", lead(`They differ most on ${list(apart.map((a) => `${inText(a)} (${percent(a.score.human.share)} against ${percent(a.score.judges.share)})`))}. ${judgeModels(task).length > 1 ? `The AI judges are ${list(judgeModels(task).map((m) => modelNames(m).model_label))}, as one alone may like work of its own kind. They agree with each other on ${agreed(task)} of ${task.pairs.length} pairs.` : `The AI judges are ${modelNames(judgeModels(task)[0]).model_label}, which may like work of its own kind.`}`), make("div", { className: "ends" }, make("h3", {}, "Person"), make("h3", {}, "AI judges")), chart);
		drawn(() => slopes(chart, seen));
	}

	let showWords;
	if (task.pairs.some((p) => p.human || p.judges.length)) showWords = showDuels();
	function showDuels() {
		const both = task.pairs.filter((p) => p.human && p.judges.length);
		const table = make("table", { className: "matrix" }), words = make("div", { className: "words" });
		table.append(make("thead", {}, make("tr", {}, make("td"), ...agents.map((a) => make("th", { scope: "col" }, a.short)))), make("tbody", {}, ...agents.map((r) => make("tr", {}, make("th", { scope: "row" }, make("img", { src: `${task.folder}/${r.id}/mark.webp`, alt: "" }), r.short), ...agents.map((c) => {
			const duel = duelOf(task, r.id, c.id);
			if (r === c || !duel) return make("td");
			const count = duel.judges.filter((j) => j.winner === r.id).length;
			const is_apart = duel.human && duel.judges.length && duel.human !== majority(duel);
			const button = make("button", { className: `${duel.human === r.id ? "won" : ""} ${is_apart ? "apart" : ""}`, ariaLabel: `${r.label} against ${c.label}: ${duel.human === r.id ? "" : "not "}picked by the person, by ${count} of ${duel.judges.length} AI judges${is_apart ? ", who do not agree with the person" : ""}`, onclick: () => put({ left: r.id, right: c.id }) }, make("span", {}, ...duel.judges.map((j) => make("i", { className: j.winner === r.id ? "on" : "" }))));
			Object.assign(button.dataset, { row: r.id, column: c.id });
			return make("td", {}, button);
		})))));
		section("duels", "Who beat whom", "Who beat whom", lead(`Read a row: how that one did against each column. Pick a square to see the two and read why.${both.length ? ` The person and most AI judges agree on ${both.filter((p) => p.human === majority(p)).length} of ${both.length} pairs.${influenced([task])}` : ""}`), make("div", { className: "key squares" }, ...[...(both.length ? [["won", "The person picked it"]] : []), ["dot", judgeModels(task).length > 1 ? `One AI judge picked it, a row for ${list(judgeModels(task).map((m) => modelNames(m).name))}` : "One AI judge picked it"], ...(both.length ? [["apart", "The person and the AI judges differ"]] : [])].map(([kind, text]) => make("span", {}, make("i", { className: kind }), text))), make("div", { className: "duels" }, make("div", { className: "scroll" }, table), words));
		return () => {
			const { left: a, right: b } = stage, duel = duelOf(task, a, b);
			for (const button of table.querySelectorAll("button")) button.ariaPressed = String(button.dataset.row === a && button.dataset.column === b);
			if (!duel) return words.replaceChildren(make("p", {}, "Pick a square to read what the judges said."));
			words.replaceChildren(make("h3", {}, `${capital(inText(by[a]))} against ${inText(by[b])}`), make("p", { className: "verdict" }, ...saying(duel)), ...duel.judges.map((j, i) => make("blockquote", {}, make("strong", {}, `${modelNames(j.model).name} judge ${duel.judges.slice(0, i + 1).filter((o) => o.model === j.model).length} picked ${j.winner === "same" ? "neither" : inText(by[j.winner])}`), make("p", {}, named(j)))), make("button", { className: "plain", textContent: "See them on the stage", onclick: () => document.querySelector("#stage").scrollIntoView() }));
		};
	}
	/** A judge's words with names in place of its A and B: "A" before a verb, or as "A's", is always the one shown first. */
	function named({ first, second, reason }) {
		return withNames(reason, inText(by[first]), inText(by[second])).replace(/(^|\. )our/g, "$1Our");
	}

	if (agents.some((a) => a.score.checks.share < 1)) {
		const rows = agents.toSorted((a, b) => b.checks.length - a.checks.length)[0].checks.map(({ name }) => ({ name, cells: agents.map((a) => a.checks.find((c) => c.name === name)) })).toSorted((a, b) => a.cells.filter((c) => c?.passed).length - b.cells.filter((c) => c?.passed).length);
		section("checks", "Checks", "What a program checked", lead("Each result was also measured by a program. The hardest checks come first."), make("div", { className: "scroll" }, make("table", { className: "checks" }, make("thead", {}, make("tr", {}, make("td"), ...agents.map((a) => make("th", { scope: "col" }, a.short)))), make("tbody", {}, ...rows.map(({ name, cells }) => make("tr", {}, make("th", { scope: "row" }, capital(name)), ...cells.map((c) => make("td", { className: c?.passed ? "passed" : "failed" }, make("span", {}, c?.passed ? "Passed" : "✕ Failed"), make("small", {}, c?.measured ?? "")))))))));
	}

	const shown = task.views.filter((v) => v.kind !== "turn");
	if (shown.length) {
		const wall = make("div", { className: "wall" });
		const show = (name) => {
			const view = shown.find((v) => v.name === name);
			wall.className = `wall ${view.is_tall ? "tall" : ""}`;
			const fill = (src) => (view.kind === "video" ? make("video", { src, muted: true, loop: true, playsInline: true, preload: "metadata", onloadedmetadata: (e) => { e.target.currentTime = e.target.duration * 0.4; }, onpointerenter: (e) => e.target.play(), onpointerleave: (e) => e.target.pause() }) : make("img", { src, alt: "", loading: "lazy" }));
			wall.replaceChildren(...agents.map((a) => make("button", { onclick: () => put({ view, right: a.id }, true) }, fill(viewer.addressOf(a.id, view)), make("span", {}, a.label))));
		};
		section("wall", "All of them", "All of them at once", lead("Pick one to put it on the stage."), ...(shown.length > 1 ? [choice("View", shown.map((v) => [v.name, v.label]), shown[0].name, show)] : []), wall);
		show(shown[0].name);
	}
	showMethod([task]);
	put({});
}

function showAll() {
	const shared = Object.keys(SOURCES).filter((who) => tasks.every((t) => t.sources.includes(who))); // Those that every test has, so that their scores can be averaged.
	const who = shared.includes("judges") ? "judges" : shared[0];
	const all = setups(tasks, who);
	const best = all.toSorted((a, b) => b.score - a.score)[0], liked = shared.includes("human") && setups(tasks, "human").toSorted((a, b) => b.score - a.score)[0];
	page.append(make("section", { className: "stage all", id: "stage" }, make("h1", {}, `${inWords(new Set(all.map((s) => s.way)).size)} AI agents, ${inWords(tasks.length).toLowerCase()} big jobs in a game`),
		make("p", { className: "lead" }, make("strong", {}, `${liked ? `A person liked ${liked.model_label} ${liked.effort} best. ` : ""}${who === "judges" ? `AI judges liked ${best.name} best` : `${best.name} did best`}, with ${percent(best.score)} over all of them.`), " Each got one short message, worked alone, and was then asked to make it even better until three hours had passed. Pick a test to compare the work."),
		make("div", { className: "tests", style: `--columns: ${Math.ceil(tasks.length / Math.ceil(tasks.length / 4))}` }, ...tasks.map((t) => {
			const firsts = bestOf(t, who);
			return make("a", { href: `?test=${encodeURIComponent(t.folder)}` }, mark(t, firsts[0]), make("h2", {}, t.label), make("p", {}, `${capital(list(firsts.map(inText)))} did best`));
		}))));
	showWorth(tasks);
	const cell = (share) => (share === undefined ? make("td", {}, "–") : make("td", { style: `--share: ${share}` }, percent(share)));
	section("tests-table", "Every test", "Who is good at what", lead(`Each result's score in each test, by ${{ human: "a person's votes", judges: "the AI judges", checks: "the checks passed" }[who]}.${shared.includes("human") ? "" : " A person has not voted on every test yet; each test's own page shows the votes it has."}`), make("div", { className: "scroll" }, make("table", { className: "scores" },
		make("thead", {}, make("tr", {}, make("td"), make("th", { scope: "col" }, "All tests"), ...tasks.map((t) => make("th", { scope: "col" }, make("a", { href: `?test=${encodeURIComponent(t.folder)}` }, t.label))))),
		make("tbody", {}, ...all.toSorted((a, b) => b.score - a.score).map((s) => make("tr", {}, make("th", { scope: "row" }, s.label), cell(s.score), ...tasks.map((t) => cell(s.by_test[t.folder]))))))));
	showMethod(tasks);
}

/** What the score cost, in money and in minutes, of one test or of the average test. */
function showWorth(some, pick) {
	const sources = some[0].sources.filter((who) => some.every((t) => t.sources.includes(who)));
	const price = make("div", { className: "chart" }), time = make("div", { className: "chart" }), price_bars = make("div"), time_bars = make("div"), effort = make("div", { className: "effort" }), table = make("table", { className: "numbers" }), words = lead("");
	const figure = (title, text, chart) => make("figure", {}, make("h3", {}, title), make("p", {}, text), chart);
	const each = some.length > 1 ? " of a test, on average" : "";
	const made = section("price", "Price and time", "", words,
		make("div", { className: "charts" }, figure("Score and price", `At the API's price${each}. Ring: first result, full dot: final. Pale band: nothing cheaper is better.`, price), figure("Score and time", `Minutes${each}. Ring: first result, full dot: final. Pale band: nothing quicker is better.`, time)),
		make("div", { className: "charts" }, figure("Where the money went", "Writing costs five times more a word than reading, but an agent reads its own work again at every step.", price_bars), figure("Where the time went", "It thinks and writes, then waits while a command it started runs, such as drawing a picture.", time_bars)), effort,
		make("details", {}, make("summary", {}, "All the numbers"), make("div", { className: "scroll" }, table)));
	const draw = (who) => {
		const found = setups(some, who), band = unbeaten(found, "price_usd"), best = band.at(-1), dearest = found.toSorted((a, b) => (b.price_usd ?? 0) - (a.price_usd ?? 0))[0];
		made.querySelector("h2").textContent = best === dearest ? "The best result cost the most" : `Paying more than ${dollars(best.price_usd)} did not buy a better result`;
		const how = who === "checks" ? "" : some.length === 1 ? ` Each score is ${some[0].agents.find((a) => a.score[who].count).score[who].count} comparisons of one run, so a small gap can be luck.` : " A small gap can be luck.";
		words.textContent = `${best === dearest ? `${best.name} got ${percent(best.score)}.` : `${dearest.name} cost ${dollars(dearest.price_usd)} and got ${percent(dearest.score)}, ${best.name} got ${percent(best.score)}.`}${how}`;
		const ours = some.length === 1 ? some[0].by.ours?.score[who] : undefined, own = ours?.count ? ours.share : undefined;
		const lit = { of: found.toSorted((a, b) => b.score - a.score)[0], by: who ?? "judges" };
		const most = Math.max(...found.map((s) => s.price_usd ?? 0));
		plot(price, found, { key: "price_usd", step: most > 10 ? 5 : most > 4 ? 1 : most > 1 ? 0.5 : 0.1, format: (v) => (most > 4 ? `$${v}` : `$${v.toFixed(2)}`), axis: "Price", own, pick, lit });
		plot(time, found, { key: "minutes", step: Math.max(...found.map((s) => s.minutes)) > 40 ? 15 : 5, format: String, axis: "Minutes", own, pick, lit });
		const order = found.toSorted((a, b) => b.score - a.score);
		bars(price_bars, order, { whole: "price_usd", part: "price_of_output_usd", format: dollars, names: ["What it wrote", "What it read"] });
		bars(time_bars, order, { whole: "minutes", part: "model_minutes", format: minutes, names: ["Thinking and writing", "Waiting for its commands"] });
		effort.replaceChildren(...[...new Set(found.map((s) => s.way))].flatMap((way) => {
			const line = found.filter((s) => s.way === way);
			if (line.length < 2) return [];
			const [low, high] = [line[0], line.at(-1)], gained = Math.round((high.score - low.score) * 100);
			const longer = Math.round(high.minutes - low.minutes);
			return make("p", { style: `--color: ${high.color}` }, make("strong", {}, `${high.model_label} ${high.effort}, from first to final`), `${gained === 0 ? "The same score" : `${Math.abs(gained)} points ${gained > 0 ? "more" : "less"}`} for ${dollars(high.price_usd - low.price_usd)} more, in ${longer ? `${Math.abs(longer)} minute${Math.abs(longer) === 1 ? "" : "s"} ${longer > 0 ? "more" : "less"}` : "the same time"}.`);
		}));
		table.replaceChildren(make("thead", {}, make("tr", {}, ...["", "Score", "Price", "Minutes", "Thinking", "Tokens written"].map((h) => make("th", { scope: "col" }, h)))), make("tbody", {}, ...order.map((s) => make("tr", {}, make("th", { scope: "row" }, s.label), ...[percent(s.score), dollars(s.price_usd), Math.round(s.minutes), Math.round(s.model_minutes), s.output_tokens ? `${Math.round(s.output_tokens / 1000)}K` : "–"].map((v) => make("td", {}, String(v)))))));
	};
	let who = sources[0];
	if (sources.length > 1) made.querySelector(".heading").append(choice("Score by", sources.map((s) => [s, SOURCES[s]]), who, (value) => { who = value; draw(who); }));
	drawn(() => draw(who));
}

function showMethod(some) {
	const one = some.length === 1 ? some[0] : undefined;
	const votes = some.reduce((sum, t) => sum + t.pairs.filter((p) => p.human).length, 0);
	const repeats = Math.min(...some.map((t) => Math.max(1, ...t.agents.map((a) => a.run ?? 1))));
	const checks = one && one.agents.every((a) => a.score.checks.share === 1) ? ` All of them passed the ${one.agents[0].checks.length} checks a program made.` : "";
	section("method", "How it works", "How it works", make("dl", {}, ...[
		["Everyone gets the same", `${one ? "The one message at the top of this page," : "One short message for each test, as a person would write it,"} and a copy of the game with its tools and docs. No internet, no help, and nothing says that it is a test. One thing differs: Claude Code let Haiku 5.5 remember 1M tokens of its work, and the others 200K.${checks}`],
		["First and final", `The first result is what an agent had when it said it was done. Then it was told “Good, but make it even better” each time it stopped, until ${one?.limit_minutes ?? 180} minutes had passed or it changed nothing more. What it had then is the final result.`],
		["Filmed by a program", "Every result is put into the same copy of the game and filmed by the same script, so that nobody picks their own best shots."],
		some.some((t) => t.sources[0] !== "checks") ? ["Names are hidden", `A person and ${inWords(Math.max(...some.flatMap((t) => t.pairs.map((p) => p.judges.length)))).toLowerCase()} AI judges (${list([...new Set(some.flatMap(judgeModels))].map((m) => modelNames(m).model_label))}) each see two results without names and pick the better one. The person sees the final results alone, the judges all of them. The score is the share of comparisons won.${influenced(some)}`] : ["A program decides", "The score is the share of its checks a result passed. Nobody votes on this test."],
		["Effort is how hard it may think", "Each model can run at several efforts. At a higher one it thinks longer before it acts, and checks its work more."],
		["Price is what the API would charge", "Every token of the run at the public list price. Judging is not in it. The runs themselves used a subscription."],
		[repeats > 1 ? `${inWords(repeats)} runs each` : "One run each, so far", `A small difference can be luck.${votes ? ` One person made ${votes} choices.` : ""} Up to three agents ran at once on one computer, which slows their commands a little.`],
		...(some.some((t) => t.by.ours) ? [["“Our own work”", "What we made for our game before this test, with an AI and over many rounds. It shows how far one run gets. The agents' copy of the game does not hold it."]] : []),
		...(one?.credits ? [["Sources", one.credits]] : []),
	].map(([term, text]) => make("div", {}, make("dt", {}, term), make("dd", {}, text)))));
}
