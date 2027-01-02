// The page's charts, drawn at the width they get.
import { make } from "./viewer.js";

export const percent = (share) => `${Math.round(share * 100)}%`;
export const dollars = (value) => (value === null || value === undefined ? "price not known" : `$${value.toFixed(2)}`);
export const minutes = (value) => `${Math.round(value)} min`;

const svg = (name, attributes, ...children) => {
	const node = document.createElementNS("http://www.w3.org/2000/svg", name);
	for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
	node.append(...children);
	return node;
};

const tip = document.body.appendChild(make("div", { className: "tip", hidden: true, role: "status" }));
function hover(node, name, ...lines) {
	const show = (x, y) => {
		tip.replaceChildren(make("strong", {}, name), ...lines.map((line) => make("div", {}, line)));
		tip.hidden = false;
		tip.style.left = `${Math.max(8, Math.min(x + 16, innerWidth - tip.offsetWidth - 8))}px`;
		tip.style.top = `${Math.max(8, y - tip.offsetHeight - 12)}px`;
	};
	node.addEventListener("pointermove", (event) => show(event.clientX, event.clientY));
	node.addEventListener("focus", () => { const { right, top } = node.getBoundingClientRect(); show(right, top); });
	for (const end of ["pointerleave", "blur"]) node.addEventListener(end, () => { tip.hidden = true; });
}
const pen = document.createElement("canvas").getContext("2d");
const widthOf = (text) => { pen.font = "15px 'Hanken Grotesk'"; return pen.measureText(text).width; };
const facts = (s) => [`Score ${percent(s.score)}`, `${dollars(s.price_usd)}, ${minutes(s.minutes)}`];

/** The setups that nothing cheaper (or quicker) beats, from the least of `key` up. */
export function unbeaten(list, key) {
	let best = -1;
	return list.filter((s) => s[key] !== null).toSorted((a, b) => a[key] - b[key] || b.score - a.score).filter((s) => s.score > best && ((best = s.score), true));
}

/** How far a point is from a box, and the box's place nearest to it. */
function reach(point, box) {
	const x = Math.max(box.x, Math.min(point.x, box.x + box.w)), y = Math.max(box.y, Math.min(point.y, box.y + box.h));
	return { x, y, distance: Math.hypot(x - point.x, y - point.y) };
}

/** Where each point's name goes: the place around it that covers the least of the lines, points and other names, and is no nearer to another point. */
function places(points, lines, taken, frame) {
	const hits = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
	const dots = points.map((p) => ({ x: p.x - 10, y: p.y - 10, w: 20, h: 20 }));
	const onLines = lines.flatMap(([a, b]) => { const count = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 5); return Array.from({ length: count }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / count - 2, y: a.y + ((b.y - a.y) * i) / count - 2, w: 4, h: 4 })); });
	for (const point of points) {
		const w = widthOf(point.name), h = 20;
		const best = [[14, -h / 2], [-w - 14, -h / 2], [12, 6], [-w - 12, 6], [12, -h - 6], [-w - 12, -h - 6], [-w / 2, 9], [-w / 2, -h - 13], [18, 22], [-w - 18, 22], [30, -h - 22], [-w - 30, -h - 22]]
			.map(([dx, dy], i) => ({ x: point.x + dx, y: point.y + dy, w, h, i }))
			.map((box) => ({ ...box, cost: box.i + taken.reduce((sum, o) => sum + hits(box, o) * 12, 0) + dots.reduce((sum, o) => sum + hits(box, o) * 3, 0) + onLines.reduce((sum, o) => sum + hits(box, o) * 4, 0) + (w * h - hits(box, frame)) * 9 + points.filter((p) => p !== point && reach(p, box).distance < reach(point, box).distance).length * 5000 }))
			.toSorted((a, b) => a.cost - b.cost)[0];
		taken.push(best);
		point.at = best;
	}
}

/** Score against price or time: a line from each agent's first to its final result, over the band of those that nothing cheaper beats. */
export function plot(box, list, { key, step, format, axis, own, pick, lit }) {
	const width = Math.max(280, box.clientWidth), height = width < 560 ? 400 : 480, left = 50, right = 44, top = 50, bottom = 58;
	const known = list.filter((s) => s[key] !== null);
	const max = Math.ceil(Math.max(...known.map((s) => s[key])) / step) * step;
	const x = (value) => left + (value / max) * (width - left - right), y = (value) => height - bottom - value * (height - top - bottom);
	const chart = svg("svg", { viewBox: `0 0 ${width} ${height}`, role: "group", "aria-label": `Score against ${axis}` });
	for (const share of [0, 0.25, 0.5, 0.75, 1]) chart.append(svg("line", { class: "grid", x1: left, x2: width - right, y1: y(share), y2: y(share) }), svg("text", { class: "tick", x: left - 12, y: y(share) + 5, "text-anchor": "end" }, percent(share)));
	const every = Math.ceil(max / step / (width < 480 ? 5 : 8));
	for (let i = 0; i * step <= max; i += every) chart.append(svg("text", { class: "tick", x: x(i * step), y: height - 30, "text-anchor": "middle" }, format(i * step)));
	chart.append(svg("text", { class: "tick", x: left, y: height - 6 }, axis));
	const band = unbeaten(known, key);
	if (band.length > 1) chart.append(svg("path", { id: `band_${key}`, class: "band", d: band.map((s, i) => `${i ? "L" : "M"}${x(s[key])} ${y(s.score)}`).join("") }));
	const taken = [], lines = [];
	if (own !== undefined) {
		const is_near = known.some((s) => x(s[key]) > width - right - 140 && Math.abs(y(s.score) - y(own)) < 40);
		const at = is_near ? left + 6 : width - right - 92;
		chart.append(svg("line", { class: "own", x1: left, x2: width - right, y1: y(own), y2: y(own) }), svg("text", { class: "tick", x: at, y: y(own) - 7 }, "Our own work"));
		taken.push({ x: at, y: y(own) - 22, w: 96, h: 20 });
		lines.push([{ x: left, y: y(own) }, { x: width - right, y: y(own) }]);
	}
	const has_final = (s) => known.some((o) => o.way === s.way && o.stage === "final");
	const points = known.map((s) => ({ s, name: s.stage === "final" ? s.short.replace(", final", "") : has_final(s) ? "first" : s.short, x: x(s[key]), y: y(s.score) }));
	for (const way of new Set(known.map((s) => s.way))) {
		const line = points.filter((p) => p.s.way === way);
		chart.append(svg("path", { class: "way", style: `--color: ${line[0].s.color}`, d: line.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join("") }));
		line.slice(1).forEach((p, i) => lines.push([line[i], p]));
	}
	places(points, lines, taken, { x: left - 4, y: 0, w: width - left + 4, h: height - 50 });
	for (const { s, name, x: cx, y: cy, at } of points) {
		const near = reach({ x: cx, y: cy }, at), pull = 9 / near.distance;
		const point = svg("g", { class: `point ${s.stage === "final" ? "full" : ""}`, style: `--color: ${s.color}`, tabindex: 0, ...(pick ? { role: "button" } : { role: "img" }), "aria-label": `${s.label}: ${facts(s).join(", ")}` },
			...(s === lit.of ? [svg("circle", { class: `lit ${lit.by}`, cx, cy, r: 90 })] : []), svg("circle", { class: "reach", cx, cy, r: 18 }), svg("circle", { cx, cy, r: 7.5 }),
			...(near.distance > 16 ? [svg("line", { class: "to_name", x1: cx + (near.x - cx) * pull, y1: cy + (near.y - cy) * pull, x2: near.x, y2: near.y })] : []),
			svg("text", { x: at.x + (at.w - widthOf(name)) / 2, y: at.y + at.h - 5 }, name));
		hover(point, s.label, ...facts(s));
		if (pick) { point.addEventListener("click", () => pick(s)); point.addEventListener("keydown", (event) => event.key === "Enter" && pick(s)); }
		chart.append(point);
	}
	chart.prepend(svg("defs", {}, ...["human", "judges", "checks"].map((by) => svg("radialGradient", { id: `lit_${by}` }, svg("stop", { offset: 0, class: by }), svg("stop", { offset: 1, class: by, "stop-opacity": 0 })))));
	box.replaceChildren(chart);
}

/** Bars of two parts each, on one scale: how much of the whole the first part is stands at the end. */
export function bars(box, list, { whole, part, format, names }) {
	const max = Math.max(...list.map((s) => s[whole] ?? 0)) || 1;
	const width = (value) => `width: ${(value / max) * 100}%`;
	box.replaceChildren(make("p", { className: "key" }, ...names.map((name) => make("span", {}, make("i"), name))), ...list.map((s) => {
		const all = s[whole], bright = Math.min(s[part] ?? 0, all ?? 0);
		const track = make("div", { className: "track" }, make("i", { style: width(bright) }), make("i", { style: width((all ?? 0) - bright) }));
		const row = make("div", { className: "bar", style: `--color: ${s.color}`, tabIndex: 0 }, make("span", {}, s.short), track, make("span", {}, ...(all === null ? ["–"] : [make("b", {}, format(all)), make("small", {}, `${format(bright)} + ${format(all - bright)}`.replace(" min +", " +"))])));
		hover(row, s.label, ...facts(s), `${names[0]}: ${format(bright)}`, `${names[1]}: ${format((all ?? 0) - bright)}`);
		return row;
	}));
}

/** Each one's score by the person on the left and by the AI judges on the right. */
export function slopes(box, agents) {
	const width = box.clientWidth, height = Math.max(260, agents.length * 34 + 60), side = width < 560 ? 140 : 190, top = 16, bottom = 16;
	const y = (share) => height - bottom - share * (height - top - bottom);
	const chart = svg("svg", { viewBox: `0 0 ${width} ${height}`, class: "slopes", role: "group", "aria-label": "Score by the person against score by the AI judges" });
	const heights = (who) => {
		const list = agents.map((a) => ({ id: a.id, at: y(a.score[who].share) })).toSorted((a, b) => a.at - b.at);
		for (let i = 1; i < list.length; i++) list[i].at = Math.max(list[i].at, list[i - 1].at + 23);
		for (let i = list.length - 1, floor = height - 4; i >= 0; floor = list[i].at - 23, i--) list[i].at = Math.min(list[i].at, floor);
		return Object.fromEntries(list.map((row) => [row.id, row.at]));
	};
	const human = heights("human"), judges = heights("judges");
	for (const a of agents) {
		const [from, to] = [y(a.score.human.share), y(a.score.judges.share)];
		const line = svg("g", { class: "point full", style: `--color: ${a.color}`, tabindex: 0, role: "img", "aria-label": `${a.label}: ${percent(a.score.human.share)} by the person, ${percent(a.score.judges.share)} by the AI judges` },
			svg("path", { class: "way", d: `M${side} ${from}L${width - side} ${to}` }), svg("circle", { cx: side, cy: from, r: 7.5 }), svg("circle", { cx: width - side, cy: to, r: 7.5 }),
			svg("text", { x: side - 16, y: human[a.id] + 5, "text-anchor": "end" }, `${a.short.replace(", final", "")} ${percent(a.score.human.share)}`), svg("text", { x: width - side + 16, y: judges[a.id] + 5 }, `${percent(a.score.judges.share)} ${a.short.replace(", final", "")}`));
		hover(line, a.label, `${percent(a.score.human.share)} by the person`, `${percent(a.score.judges.share)} by the AI judges`);
		chart.append(line);
	}
	box.replaceChildren(chart);
}
