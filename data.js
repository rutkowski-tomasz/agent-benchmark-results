// The results as the page uses them: names, scores, and each setup's averages over its runs and tests.
const read = async (path) => (await fetch(path)).json();
export const names = await read("tasks.json");
const FAMILIES = ["haiku", "sonnet", "opus", "fable"];
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
export const SOURCES = { human: "Human votes", judges: "AI judges", checks: "Checks passed" };

export async function load(folder) {
	const task = await read(`${folder}/data.json`);
	const winners = {
		human: task.pairs.filter((p) => p.human).map((p) => ({ pair: p.pair, winner: p.human, of: 1 })),
		judges: task.pairs.flatMap((p) => p.judges.map((j) => ({ pair: p.pair, winner: j.winner, of: p.judges.length }))),
	};
	const agents = task.contestants.map((c) => {
		const passed = c.checks.filter((check) => check.passed).length;
		const score = { human: won(c.id, winners.human), judges: won(c.id, winners.judges), checks: { points: passed, count: c.checks.length, share: passed / c.checks.length } };
		return { ...c, ...named(c), score };
	});
	const several = agents.some((a) => a.run > 1);
	for (const a of agents) if (several && a.run) for (const key of ["label", "short"]) a[key] += `, run ${a.run}`;
	// The one that saw them all ranks them: a person votes among the final results alone.
	const sources = ["human", "judges"].filter((who) => winners[who].length).sort((a, b) => agents.filter((o) => o.score[b].count).length - agents.filter((o) => o.score[a].count).length);
	if (!sources.length || agents.some((a) => a.score.checks.share < 1)) sources.push("checks");
	agents.sort((a, b) => sources.map((who) => b.score[who].share - a.score[who].share).find(Boolean) ?? 0);
	agents.forEach((a, i) => { a.place = i && agents[i - 1].score[sources[0]].share === a.score[sources[0]].share ? agents[i - 1].place : i + 1; });
	return { ...task, folder, agents, sources, by: Object.fromEntries(agents.map((a) => [a.id, a])), title: task.title.replace("{count}", inWords(new Set(agents.filter((a) => !a.isOurs).map((a) => a.way)).size)) };
}

export const inWords = (count) => ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"][count] ?? String(count);

/** "claude-opus-5-6" as "Opus", "Opus 5.6" and "opus". */
export function modelNames(model) {
	const [, family, major, minor] = model.match(/claude-(\w+)-(\d+)-?(\d+)?/);
	const name = family[0].toUpperCase() + family.slice(1);
	return { family, name, model_label: `${name} ${major}${minor ? `.${minor}` : ""}` };
}

function named({ id, model, effort, stage }) {
	if (id === "ours") return { isOurs: true, setup: "ours", family: "ours", label: "Our own work", short: "Our own", color: "var(--ours)" };
	const { family, name, model_label } = modelNames(model);
	return { setup: `${model} ${effort} ${stage}`, way: `${model} ${effort}`, run: Number(id.split("_").at(-2)), family, model_label, label: `${model_label} ${effort}, ${stage}`, short: `${name} ${effort}, ${stage}`, color: `var(--${family}, var(--ours))` };
}

/** What one won of the pairs it was in, a "same" as a half, a pair's point split between all `of` who judged it. */
function won(id, winners) {
	const played = winners.filter((w) => w.pair.includes(id));
	const points = Math.round(1000 * played.reduce((sum, w) => sum + (w.winner === id ? 1 : w.winner === "same" ? 0.5 : 0) / w.of, 0)) / 1000;
	const count = new Set(played.map((w) => w.pair.join())).size;
	return { points, count, share: count ? points / count : 0 };
}

/** Each setup with its averages, first over its runs of a test, then over the tests. `who` gives the score, or the first source a test has. */
export function setups(tasks, who) {
	const found = new Map();
	for (const task of tasks) for (const a of task.agents) if (!a.isOurs) {
		const { setup, way, stage, family, model, model_label, effort, color } = a;
		const name = `${family[0].toUpperCase()}${family.slice(1)} ${effort}, ${stage}`;
		const entry = found.get(setup) ?? found.set(setup, { id: setup, way, stage, family, model, model_label, effort, color, label: `${model_label} ${effort}, ${stage}`, name: `${model_label} ${effort}'s ${stage} result`, short: name, tests: new Map() }).get(setup);
		entry.tests.set(task, [...(entry.tests.get(task) ?? []), a]);
	}
	const mean = (list) => { const known = list.filter((v) => v !== null && v !== undefined); return known.length ? known.reduce((sum, v) => sum + v, 0) / known.length : null; };
	return [...found.values()].map(({ tests, ...entry }) => {
		const over = (value) => mean([...tests].map(([task, list]) => mean(list.map((a) => value(a, task)))));
		const share = (task, a) => { const { share, count } = a.score[who && task.sources.includes(who) ? who : task.sources[0]]; return count ? share : null; };
		return {
			...entry, score: over((a, task) => share(task, a)), minutes: over((a) => a.minutes), model_minutes: over((a) => a.model_minutes ?? a.minutes),
			price_usd: over((a) => a.price_usd), price_of_output_usd: over((a) => a.price_of_output_usd), output_tokens: over((a) => a.output_tokens),
			by_test: Object.fromEntries([...tests].map(([task, list]) => [task.folder, mean(list.map((a) => share(task, a)))])), test_count: tests.size,
		};
	}).filter((s) => s.score !== null).sort((a, b) => FAMILIES.indexOf(a.family) - FAMILIES.indexOf(b.family) || a.model.localeCompare(b.model) || EFFORTS.indexOf(a.effort) - EFFORTS.indexOf(b.effort) || a.stage.localeCompare(b.stage) * -1);
}

export const duelOf = (task, a, b) => task.pairs.find((p) => p.pair.includes(a) && p.pair.includes(b));
/** Whom most judges of a pair picked, or "same". */
export function majority({ pair: [a, b], judges }) {
	const count = (id) => judges.filter((j) => j.winner === id).length;
	return count(a) === count(b) ? "same" : count(a) > count(b) ? a : b;
}

/** What to know of a person's votes given with the AI judges' picks in sight, or nothing. */
export function influenced(tasks) {
	const votes = tasks.flatMap((t) => t.pairs.filter((p) => p.human)), seen = votes.filter((p) => p.saw_judges).length;
	return seen ? ` The person could see the AI judges' picks for ${seen} of ${votes.length} votes, so the two may agree more than they would alone.` : "";
}

/** How many judges saw a pair, in words. */
export function judgeCount(tasks) {
	const counts = tasks.flatMap((t) => t.pairs.map((p) => p.judges.length)).filter(Boolean), [fewest, most] = [Math.min(...counts), Math.max(...counts)];
	return fewest === most ? `${inWords(most)} judges see each pair.` : `${inWords(fewest)} to ${inWords(most).toLowerCase()} judges see a pair, all ${inWords(most).toLowerCase()} where the first ${inWords(fewest).toLowerCase()} differ.`;
}

/** The models that judged a test. */
export const judgeModels = (task) => [...new Set(task.pairs.flatMap((p) => p.judges.map((j) => j.model)))];
/** Of how many pairs most judges of every model picked the same. */
export const agreed = (task) => task.pairs.filter((p) => new Set(judgeModels(task).map((model) => majority({ pair: p.pair, judges: p.judges.filter((j) => j.model === model) }))).size === 1).length;
