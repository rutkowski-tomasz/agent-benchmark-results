// The results page: one test, or all of them together once there are several.
import { SOURCES, agreed, duelOf, inWords, judgeModels, load, majority, modelNames, names, setups } from "./data.js";
import { bars, dollars, minutes, percent, plot, slopes, unbeaten } from "./charts.js";
import { Viewer, decode, drawSound, fades, make } from "./viewer.js";

const page = document.querySelector("#page");
const tasks = await Promise.all(names.map(load));
const wanted = new URLSearchParams(location.search).get("test");
const task = tasks.length === 1 ? tasks[0] : tasks.find((t) => t.folder === wanted);
const is_narrow = matchMedia("(max-width: 760px)").matches; // There the two stand one above the other.
/** Comparisons won, one that both won as a half. */
const inPoints = (value) => `${Math.floor(value) || (value % 1 ? "" : 0)}${value % 1 ? "½" : ""}`;
const inText = (a) => (a.isOurs ? "our own work" : a.short);
const list = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);
const capital = (text) => text.replace(/^./, (letter) => letter.toUpperCase());

/** The agent that scored highest in a test, or all that share its first place. */
function bestOf({ agents }, who) {
	const top = Math.max(...agents.filter((a) => !a.isOurs).map((a) => a.score[who].share));
	return agents.filter((a) => !a.isOurs && a.score[who].share === top);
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
else showAll();
document.querySelector("main").style.setProperty("--top", `${document.querySelector(".top").offsetHeight}px`);
const links = [...document.querySelectorAll("#sections a")];
const watcher = new IntersectionObserver((seen) => { for (const { target, isIntersecting } of seen) links.find((a) => a.hash === `#${target.id}`)?.classList.toggle("here", isIntersecting); }, { rootMargin: "-40% 0px -59% 0px" }); // What crosses a line in the window's upper half.
for (const part of page.children) watcher.observe(part);
if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();

function shape(address) {
	const canvas = make("canvas");
	decode(address).then((buffer) => drawn(() => drawSound(canvas, buffer)));
	return canvas;
}
/** How one looks in a row: its picture, its sound's shape, or its checks. */
function mark(t, a) {
	const sound = t.views.find((v) => v.kind === "sound");
	if (sound) return shape(`${t.folder}/${a.id}/${sound.name}.mp3`);
	if (t.views.some((v) => v.kind !== "text")) return make("img", { src: `${t.folder}/${a.id}/mark.webp`, alt: "", loading: "lazy" });
	return make("span", { className: "count" }, `${a.score.checks.points}`, make("small", {}, ` of ${a.score.checks.count} checks`));
}

function showTest() {
	document.title = `${task.label} – Agent benchmark`;
	const { agents, by, sources } = task;
	const best = (who) => list(bestOf(task, who).map((a) => a.label));

	// The stage: two results at once. The address holds what is on it, so that a comparison can be sent.
	const asked = new URLSearchParams(location.search);
	const known = (id) => (by[id] || (id === "reference" && task.views.some((v) => v.reference)) ? id : undefined);
	const first = agents.find((a) => !a.isOurs);
	const stage = {
		left: known(asked.get("left")) ?? first.id,
		right: known(asked.get("right")) ?? (agents.find((a) => !a.isOurs && a.family !== first.family) ?? agents.find((a) => a !== first)).id,
		view: task.views.find((v) => v.name === asked.get("view")) ?? task.views[0],
		is_over: asked.has("over"),
	};
	if (stage.left === stage.right) stage.right = agents.find((a) => a.id !== stage.left).id;
	const sideName = (id) => (id === "reference" ? (task.reference_label ?? "What to match") : by[id].label);
	const winner = sources.length > 1 && sources[0] === "human" && best("human") !== best("judges") ? `A person liked ${best("human")} best, AI judges ${best("judges")}.` : sources[0] === "checks" ? `${best("checks")} passed the most checks.` : `${sources.length > 1 && sources[0] === "human" ? "A person and AI judges" : sources[0] === "human" ? "A person" : "AI judges"} liked ${best(sources[0])} best.`;
	const box = make("div", { tabIndex: 0, ariaLabel: "The two results" });
	const viewer = new Viewer(box, (side, view) => (side === "reference" ? `${task.folder}/${view.reference}` : `${task.folder}/${side}/${view.name}.${{ sound: "mp3", video: "mp4", text: "txt" }[view.kind] ?? "webp"}`));
	const left = make("div", { className: "side" }), right = make("div", { className: "side" }), verdict = make("p", { className: "verdict" }), row = make("div", { className: "row" });
	const views = choice("View", task.views.map((v) => [v.name, v.label]), stage.view.name, (name) => put({ view: task.views.find((v) => v.name === name) }));
	views.hidden = task.views.length < 2;
	const over = choice("How to compare", [["", "Side by side"], ["over", "One over the other"]], stage.is_over ? "over" : "", (value) => put({ is_over: Boolean(value) }));
	page.append(make("section", { className: "stage", id: "stage" },
		make("h1", {}, task.title), make("p", { className: "lead" }, make("strong", {}, winner), ` ${task.about}`),
		make("div", { className: "tools" }, views, over), make("div", { className: "floor" }, box, make("div", { className: "sides" }, left, verdict, right)), make("p", { className: "order" }, `Best first, by ${{ human: "the person's votes", judges: "the AI judges", checks: "the checks passed" }[sources[0]]}${sources[0] === "checks" ? "" : ". 5/6: won 5 of its 6 comparisons"}`), row));
	fades(row);

	function facts(id) {
		if (id === "reference") return [task.reference_about ?? "This is what every agent had to match."];
		const a = by[id];
		const said = sources.map((who) => { const { points, count } = a.score[who]; return who === "checks" ? `passed ${points} of ${count} checks` : `${inPoints(points)} of ${count} by ${who === "human" ? "the person" : "AI judges"}`; });
		return [a.isOurs ? "Made by us before, over many rounds" : `${dollars(a.price_usd)}, ${a.minutes} minutes${a.is_out_of_time ? ", stopped by the time limit" : ""}`, `${sources[0] === "checks" ? "" : "Won "}${said.join(", ")}`.replace(/^passed/, "Passed")];
	}
	/** Puts something else on the stage. One already on the other side changes places with it. */
	function put(change, is_far = false) {
		if (change.left && change.left === stage.right && !change.right) change.right = stage.left;
		if (change.right && change.right === stage.left && !change.left) change.left = stage.right;
		Object.assign(stage, change);
		if ([stage.left, stage.right].includes("reference") && !stage.view.reference) stage.view = task.views.find((v) => v.reference);
		for (const button of views.children) button.ariaPressed = String(button.value === stage.view.name);
		over.hidden = !["turn", "cutout", "picture", "video"].includes(stage.view.kind) || [stage.left, stage.right].includes("reference");
		const { left: a, right: b } = stage;
		page.querySelector("#stage").classList.toggle("laid", ["turn", "cutout"].includes(stage.view.kind) && a !== "reference" && b !== "reference"); // The names lie on the dark floor.
		const duel = duelOf(task, a, b);
		for (const [where, id] of [[left, a], [right, b]]) {
			const side = where === left ? "left" : "right";
			const select = make("select", { ariaLabel: `Result on the ${side}` }, ...agents.map((o) => new Option(o.label, o.id, false, o.id === id)));
			if (task.views.some((v) => v.reference)) select.append(new Option(sideName("reference"), "reference", false, id === "reference"));
			select.addEventListener("change", () => put({ [side]: select.value }));
			where.replaceChildren(select, ...facts(id).map((text) => make("p", {}, text)));
			where.classList.toggle("picked", duel?.human === id);
		}
		verdict.replaceChildren(...(duel ? saying(duel) : []), ...(duel?.judges.length ? [make("a", { href: "#duels" }, "Read why")] : []));
		for (const tile of row.children) for (const button of tile.querySelectorAll("button")) button.ariaPressed = String(stage[button.value] === tile.dataset.id);
		viewer.show(stage.view, [a, b], stage.is_over && !over.hidden).then(() => { for (const [i, pane] of box.querySelectorAll(".pane").entries()) pane.classList.toggle("picked", duel?.human === [a, b][i]); });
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
		const made = make("div", { className: "tile" }, picture, make("span", { className: "name" }, ...(id === "reference" ? [sideName(id)] : [make("b", {}, `${by[id].place}`), by[id].short])), make("span", { className: "marks" }, id === "reference" ? (task.reference_about ? "\u00a0" : "What to match") : sources.map((who) => `${{ human: "Person", judges: "AI", checks: "Checks" }[who]} ${inPoints(by[id].score[who].points)}/${by[id].score[who].count}`).join(", ")), make("span", { className: "where" }, ...["left", "right"].map((side) => make("button", { value: side, textContent: is_narrow ? { left: "Top", right: "Bottom" }[side] : capital(side), ariaLabel: `Put ${sideName(id)} on the ${side}`, onclick: () => put({ [side]: id }) }))));
		made.dataset.id = id;
		return made;
	};
	row.append(...agents.map((a) => tile(a.id, mark(task, a))));
	const matched = task.views.find((v) => v.reference);
	if (matched) row.append(tile("reference", /webp$/.test(matched.reference) ? make("img", { src: `${task.folder}/${matched.reference}`, alt: "", className: "photo" }) : /mp3$/.test(matched.reference) ? shape(`${task.folder}/${matched.reference}`) : make("span")));

	showWorth([task], (s) => put({ left: agents.find((a) => a.setup === s.id).id }, true));

	if (sources.includes("human") && sources.includes("judges")) {
		const apart = agents.toSorted((a, b) => Math.abs(b.score.human.share - b.score.judges.share) - Math.abs(a.score.human.share - a.score.judges.share)).slice(0, 2);
		const chart = make("div", { className: "chart" });
		section("judges", "Judges", "The person and the AI judges", lead(`They differ most on ${list(apart.map((a) => `${inText(a)} (${percent(a.score.human.share)} against ${percent(a.score.judges.share)})`))}. ${judgeModels(task).length > 1 ? `The AI judges are ${list(judgeModels(task).map((m) => modelNames(m).model_label))}, as one alone may like work of its own kind. They agree with each other on ${agreed(task)} of ${task.pairs.length} pairs.` : `The AI judges are ${modelNames(judgeModels(task)[0]).model_label}, which may like work of its own kind.`}`), make("div", { className: "ends" }, make("h3", {}, "Person"), make("h3", {}, "AI judges")), chart);
		drawn(() => slopes(chart, agents));
	}

	let showWords;
	if (task.pairs.some((p) => p.human || p.judges.length)) showWords = showDuels();
	function showDuels() {
		const both = task.pairs.filter((p) => p.human && p.judges.length);
		const table = make("table", { className: "matrix" }), words = make("div", { className: "words" });
		table.append(make("thead", {}, make("tr", {}, make("td"), ...agents.map((a) => make("th", { scope: "col" }, a.short)))), make("tbody", {}, ...agents.map((r) => make("tr", {}, make("th", { scope: "row" }, ...(r.has_no_picture ? [] : [make("img", { src: `${task.folder}/${r.id}/mark.webp`, alt: "" })]), r.short), ...agents.map((c) => {
			const duel = duelOf(task, r.id, c.id);
			if (r === c || !duel) return make("td");
			const count = duel.judges.filter((j) => j.winner === r.id).length;
			const is_apart = duel.human && duel.judges.length && duel.human !== majority(duel);
			const button = make("button", { className: `${duel.human === r.id ? "won" : ""} ${is_apart ? "apart" : ""}`, ariaLabel: `${r.label} against ${c.label}: ${duel.human === r.id ? "" : "not "}picked by the person, by ${count} of ${duel.judges.length} AI judges${is_apart ? ", who do not agree with the person" : ""}`, onclick: () => put({ left: r.id, right: c.id }) }, make("span", {}, ...duel.judges.map((j) => make("i", { className: j.winner === r.id ? "on" : "" }))));
			Object.assign(button.dataset, { row: r.id, column: c.id });
			return make("td", {}, button);
		})))));
		section("duels", "Who beat whom", "Who beat whom", lead(`Read a row: how that one did against each column. Pick a square to see the two and read why.${both.length ? ` The person and most AI judges agree on ${both.filter((p) => p.human === majority(p)).length} of ${both.length} pairs.` : ""}`), make("div", { className: "key squares" }, ...[...(both.length ? [["won", "The person picked it"]] : []), ["dot", judgeModels(task).length > 1 ? `One AI judge picked it, a row for ${list(judgeModels(task).map((m) => modelNames(m).name))}` : "One AI judge picked it"], ...(both.length ? [["apart", "The person and the AI judges differ"]] : [])].map(([kind, text]) => make("span", {}, make("i", { className: kind }), text))), make("div", { className: "duels" }, make("div", { className: "scroll" }, table), words));
		return () => {
			const { left: a, right: b } = stage, duel = duelOf(task, a, b);
			for (const button of table.querySelectorAll("button")) button.ariaPressed = String(button.dataset.row === a && button.dataset.column === b);
			if (!duel) return words.replaceChildren(make("p", {}, "Pick a square to read what the judges said."));
			words.replaceChildren(make("h3", {}, `${capital(inText(by[a]))} against ${inText(by[b])}`), make("p", { className: "verdict" }, ...saying(duel)), ...duel.judges.map((j, i) => make("blockquote", {}, make("strong", {}, `${modelNames(j.model).name} judge ${duel.judges.slice(0, i + 1).filter((o) => o.model === j.model).length} picked ${j.winner === "same" ? "neither" : inText(by[j.winner])}`), make("p", {}, named(j)))), make("button", { className: "plain", textContent: "See them on the stage", onclick: () => document.querySelector("#stage").scrollIntoView() }));
		};
	}
	/** A judge's words with names in place of its A and B: "A" before a verb, or as "A's", is always the one shown first. */
	function named({ first, second, reason }) {
		return reason.replace(/\bA(?='s\b| (?:is|has|had|looks|wins|matches|gets|reads|sounds|feels|and B|or B)\b)/g, inText(by[first])).replace(/\bB\b/g, inText(by[second])).replace(/(^|\. )our/g, "$1Our");
	}

	if (agents.some((a) => a.score.checks.share < 1)) {
		const rows = agents[0].checks.map(({ name }) => ({ name, cells: agents.map((a) => a.checks.find((c) => c.name === name)) })).toSorted((a, b) => a.cells.filter((c) => c?.passed).length - b.cells.filter((c) => c?.passed).length);
		section("checks", "Checks", "What a program checked", lead("Each result was also measured by a program. The hardest checks come first."), make("div", { className: "scroll" }, make("table", { className: "checks" }, make("thead", {}, make("tr", {}, make("td"), ...agents.map((a) => make("th", { scope: "col" }, a.short)))), make("tbody", {}, ...rows.map(({ name, cells }) => make("tr", {}, make("th", { scope: "row" }, capital(name)), ...cells.map((c) => make("td", { className: c?.passed ? "passed" : "failed" }, make("span", {}, c?.passed ? "Passed" : "✕ Failed"), make("small", {}, c?.measured ?? "")))))))));
	}

	const shown = task.views.filter((v) => v.kind !== "text" && v.kind !== "sound" && v.kind !== "turn");
	if (shown.length) {
		const wall = make("div", { className: "wall" });
		const show = (name) => {
			const view = shown.find((v) => v.name === name);
			wall.className = `wall ${view.kind}`;
			const fill = (src) => (view.kind === "video" ? make("video", { src, muted: true, loop: true, playsInline: true, preload: "metadata", onloadedmetadata: (e) => { e.target.currentTime = e.target.duration * 0.4; }, onpointerenter: (e) => e.target.play(), onpointerleave: (e) => e.target.pause() }) : make("img", { src, alt: "", loading: "lazy" }));
			wall.replaceChildren(...[...agents.map((a) => [a.id, viewer.addressOf(a.id, view)]), ...(view.reference ? [["reference", `${task.folder}/${view.reference}`]] : [])].map(([id, src]) => make("button", { className: id === "reference" ? "photo" : "", onclick: () => put({ view, right: id }, true) }, fill(src), make("span", {}, sideName(id)))));
		};
		section("wall", "All of them", "All of them at once", lead("Pick one to put it on the stage."), choice("View", shown.map((v) => [v.name, v.label]), shown[0].name, show), wall);
		show(shown[0].name);
	}
	showMethod([task]);
	put({});
}

function showAll() {
	const who = Object.keys(SOURCES).find((who) => tasks.every((t) => t.sources.includes(who))); // One that every test has, so that their scores can be averaged.
	const all = setups(tasks, who);
	const best = all.toSorted((a, b) => b.score - a.score)[0];
	page.append(make("section", { className: "stage all", id: "stage" }, make("h1", {}, `${inWords(all.length)} AI agents, ${inWords(tasks.length).toLowerCase()} hard tests`),
		make("p", { className: "lead" }, make("strong", {}, `${who === "judges" ? `AI judges liked ${best.label} best` : `${best.label} did best`} over all of them, with ${percent(best.score)}.`), " Each works alone, with the same files and time. Pick a test to compare the work."),
		make("div", { className: "tests", style: `--columns: ${Math.ceil(tasks.length / Math.ceil(tasks.length / 4))}` }, ...tasks.map((t) => {
			const firsts = bestOf(t, who);
			return make("a", { href: `?test=${encodeURIComponent(t.folder)}` }, mark(t, firsts[0]), make("h2", {}, t.label), make("p", {}, `${list(firsts.map((a) => a.short))} did best`));
		}))));
	showWorth(tasks);
	const cell = (share) => (share === undefined ? make("td", {}, "–") : make("td", { style: `--share: ${share}` }, percent(share)));
	section("tests-table", "Every test", "Who is good at what", lead(`Each agent's score in each test, by ${{ human: "a person's votes", judges: "the AI judges", checks: "the checks passed" }[who]}.${who === "judges" ? " A person has not voted on every test yet; each test's own page shows the votes it has." : ""}`), make("div", { className: "scroll" }, make("table", { className: "scores" },
		make("thead", {}, make("tr", {}, make("td"), make("th", { scope: "col" }, "All tests"), ...tasks.map((t) => make("th", { scope: "col" }, make("a", { href: `?test=${encodeURIComponent(t.folder)}` }, t.label))))),
		make("tbody", {}, ...all.toSorted((a, b) => b.score - a.score).map((s) => make("tr", {}, make("th", { scope: "row" }, s.label), cell(s.score), ...tasks.map((t) => cell(s.by_test[t.folder]))))))));
	showMethod(tasks);
}

/** What the score cost, in money and in minutes, of one test or of the average test. */
function showWorth(some, pick) {
	const sources = Object.keys(SOURCES).filter((who) => some.every((t) => t.sources.includes(who)));
	const price = make("div", { className: "chart" }), time = make("div", { className: "chart" }), price_bars = make("div"), time_bars = make("div"), effort = make("div", { className: "effort" }), table = make("table", { className: "numbers" }), words = lead("");
	const figure = (title, text, chart) => make("figure", {}, make("h3", {}, title), make("p", {}, text), chart);
	const each = some.length > 1 ? " of a test, on average" : "";
	const made = section("price", "Price and time", "", words,
		make("div", { className: "charts" }, figure("Score and price", `At the API's price${each}. Full dot: highest effort. Pale band: nothing cheaper is better.`, price), figure("Score and time", `Minutes${each}. Full dot: highest effort. Pale band: nothing quicker is better.`, time)),
		make("div", { className: "charts" }, figure("Where the money went", "Writing costs five times more a word than reading, but an agent reads its own work again at every step.", price_bars), figure("Where the time went", "It thinks and writes, then waits while a command it started runs, such as drawing a picture.", time_bars)), effort,
		make("details", {}, make("summary", {}, "All the numbers"), make("div", { className: "scroll" }, table)));
	const draw = (who) => {
		const found = setups(some, who), band = unbeaten(found, "price_usd"), best = band.at(-1), dearest = found.toSorted((a, b) => (b.price_usd ?? 0) - (a.price_usd ?? 0))[0];
		made.querySelector("h2").textContent = best === dearest ? "The best result cost the most" : `Paying more than ${dollars(best.price_usd)} did not buy a better result`;
		const how = who === "checks" ? "" : some.length === 1 ? ` Each score is ${some[0].agents[0].score[who].count} comparisons of one run, so a small gap can be luck.` : " A small gap can be luck.";
		words.textContent = `${best === dearest ? `${best.label} got ${percent(best.score)}.` : `${dearest.label} cost ${dollars(dearest.price_usd)} and got ${percent(dearest.score)}, ${best.label} got ${percent(best.score)}.`}${how}`;
		const own = some.length === 1 ? some[0].by.ours?.score[who].share : undefined;
		const lit = { of: found.toSorted((a, b) => b.score - a.score)[0], by: who ?? "judges" };
		const most = Math.max(...found.map((s) => s.price_usd ?? 0));
		plot(price, found, { key: "price_usd", step: most > 10 ? 5 : most > 4 ? 1 : most > 1 ? 0.5 : 0.1, format: (v) => (most > 4 ? `$${v}` : `$${v.toFixed(2)}`), axis: "Price", own, pick, lit });
		plot(time, found, { key: "minutes", step: Math.max(...found.map((s) => s.minutes)) > 40 ? 15 : 5, format: String, axis: "Minutes", own, pick, lit });
		const order = found.toSorted((a, b) => b.score - a.score);
		bars(price_bars, order, { whole: "price_usd", part: "price_of_output_usd", format: dollars, names: ["What it wrote", "What it read"] });
		bars(time_bars, order, { whole: "minutes", part: "model_minutes", format: minutes, names: ["Thinking and writing", "Waiting for its commands"] });
		effort.replaceChildren(...[...new Set(found.map((s) => s.model))].flatMap((model) => {
			const line = found.filter((s) => s.model === model);
			if (line.length < 2) return [];
			const [low, high] = [line[0], line.at(-1)], gained = Math.round((high.score - low.score) * 100);
			const longer = Math.round(high.minutes - low.minutes);
			return make("p", { style: `--color: ${high.color}` }, make("strong", {}, `${high.model_label}, from ${low.effort} to ${high.effort} effort`), `${gained === 0 ? "The same score" : `${Math.abs(gained)} points ${gained > 0 ? "more" : "less"}`} for ${dollars(high.price_usd - low.price_usd)} more, in ${longer ? `${Math.abs(longer)} minute${Math.abs(longer) === 1 ? "" : "s"} ${longer > 0 ? "more" : "less"}` : "the same time"}.`);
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
		["Everyone gets the same", `${one ? `${one.brief} ` : ""}No internet, no memory of earlier work, no help.${checks}`],
		["Time has a limit", `${one ? `${one.limit_minutes} minutes` : "Each test has its own"}, and the agent is told so. What it has by then counts.`],
		some.some((t) => t.sources[0] !== "checks") ? ["Comparisons are blind", `A person and ${inWords(Math.max(...some.flatMap((t) => t.pairs.map((p) => p.judges.length)))).toLowerCase()} AI judges (${list([...new Set(some.flatMap(judgeModels))].map((m) => modelNames(m).model_label))}) each see two results without names and pick the better one. The score is the share of comparisons won.`] : ["A program decides", "The score is the share of its checks a result passed. Nobody votes on this test."],
		["Effort is how hard it may think", "Each model can run at several efforts. At a higher one it thinks longer before it acts, and checks its work more."],
		["Price is what the API would charge", "Every token of the run at the public list price. Judging is not in it. The runs themselves used a subscription."],
		[repeats > 1 ? `${inWords(repeats)} runs each` : "One run each, so far", `A small difference can be luck.${votes ? ` One person made ${votes} choices.` : ""} Up to three agents ran at once on one computer, which slows their commands a little.`],
		...(some.some((t) => t.by.ours) ? [["“Our own work”", "What we made for our game before this test, with an AI and over many rounds. It shows how far one run gets."]] : []),
		...(one?.credits ? [["Sources", one.credits]] : []),
	].map(([term, text]) => make("div", {}, make("dt", {}, term), make("dd", {}, text)))));
}
