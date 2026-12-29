// Shows the same view of two or three results at once, for the results page and the scoring page.
// A new kind of view is a function in KINDS that fills a pane.

export function make(tag, properties = {}, ...children) {
	const made = Object.assign(document.createElement(tag), properties);
	made.append(...children);
	return made;
}

const FRAMES = 72;
const IN_FRONT = 8; // The frame from the front left.
const CLICK = matchMedia("(hover: none)").matches ? "Tap" : "Click";
export const SAYS = { turn: `Drag to turn both. ${CLICK} to zoom.`, cutout: `${CLICK} to zoom both.`, picture: `${CLICK} to zoom both.` };
const CAN_LIE_OVER = ["turn", "cutout", "picture", "video"];
const seconds = (time) => `${time.toFixed(1)} s`;

/** What a pane shows, by its view's kind. Each gives back what it can do: turn, or play as one of `players`. */
const KINDS = {
	turn(pane, address) {
		const show = make("img", { alt: "", draggable: false });
		const frames = Array.from({ length: FRAMES }, (_, i) => address.replace(/turn(?=\.\w+$)/, `turn_${String(i).padStart(2, "0")}`));
		const near = (i) => Math.min(Math.abs(i - IN_FRONT), FRAMES - Math.abs(i - IN_FRONT));
		const images = new Map(frames.map((src, i) => [i, src]).sort(([a], [b]) => near(a) - near(b)).map(([i, src]) => [i, make("img", { src })])); // The first to be seen come first.
		pane.append(show);
		return { turn: (frame) => { const image = images.get(frame); if (image.complete) show.src = image.src; else image.onload = () => { show.src = image.src; }; } };
	},
	cutout: (pane, address) => pane.append(make("img", { src: address, alt: "", draggable: false })),
	picture: (pane, address) => pane.append(make("img", { src: address, alt: "", draggable: false })),
	/** Its sound plays apart from it: a video that starts with its own sound starts late, and phones refuse to start one again. */
	video(pane, address, { has_sound }) {
		const video = make("video", { muted: true, playsInline: true, preload: "auto" });
		pane.append(video);
		// Whole in memory, so that both can be moved to the same moment at once.
		const loaded = fetch(address).then((r) => r.blob());
		const shown = loaded.then((blob) => new Promise((done, fail) => { video.onloadeddata = done; video.onerror = fail; video.src = URL.createObjectURL(blob); }));
		let buffer, source, is_heard = false, speed = 1;
		const decoded = has_sound && loaded.then((blob) => blob.arrayBuffer()).then((data) => speaker().decodeAudioData(data)).then((made) => { buffer = made; });
		const quiet = () => { source?.disconnect(); source = undefined; };
		const sound = (time) => {
			quiet();
			if (!is_heard || video.paused || time >= buffer.duration) return;
			source = new AudioBufferSourceNode(speaker(), { buffer, playbackRate: speed });
			source.connect(speaker().destination);
			source.start(0, time);
		};
		return {
			ready: Promise.all([shown, decoded]), duration: () => video.duration,
			hear: (on, time) => { if (on === is_heard) return; is_heard = on; sound(time); },
			play: (time, at_speed) => { speed = at_speed; video.currentTime = Math.min(time, video.duration); video.playbackRate = speed; if (time < video.duration) video.play(); sound(time); },
			pause: () => { video.pause(); quiet(); },
			at: (time) => {
				if (video.paused) { video.currentTime = Math.min(time, video.duration); return; }
				// One a little off catches up by its speed: moving it would stop it for a moment, and put it off again.
				const late = time - video.currentTime, rate = speed * (Math.abs(late) < 0.03 ? 1 : late > 0 ? 1.2 : 0.8);
				if (Math.abs(late) > 0.4 && !video.seeking && time < video.duration) video.currentTime = time;
				else if (video.playbackRate !== rate) video.playbackRate = rate;
			},
			end: () => { video.pause(); quiet(); URL.revokeObjectURL(video.src); },
		};
	},
	sound(pane, address) {
		const canvas = make("canvas");
		pane.append(canvas);
		let buffer, source, gain, is_heard = false;
		return {
			ready: fetch(address).then((r) => r.arrayBuffer()).then((data) => speaker().decodeAudioData(data)).then((decoded) => { buffer = decoded; }),
			duration: () => buffer.duration,
			loudest: () => loudest(buffer),
			hear: (on) => { is_heard = on; if (gain) gain.gain.value = on ? 1 : 0; },
			play(time) {
				source = new AudioBufferSourceNode(speaker(), { buffer });
				gain = new GainNode(speaker(), { gain: is_heard ? 1 : 0 });
				source.connect(gain).connect(speaker().destination);
				if (time < buffer.duration) source.start(0, time);
			},
			pause: () => { source?.disconnect(); source = undefined; },
			at: (time, whole, peak) => drawSound(canvas, buffer, { time, whole, peak, is_heard }),
			end: () => source?.disconnect(),
		};
	},
	async text(pane, address) {
		const text = await (await fetch(address)).text();
		pane.append(make("pre", { tabIndex: 0 }, ...text.split("\n").map((line) => make("span", { className: /^\+(?!\+\+)/.test(line) ? "added" : /^-(?!--)/.test(line) ? "removed" : /^(@@|diff |\+\+\+|---)/.test(line) ? "place" : "" }, `${line}\n`))));
	},
};

let context;
const speaker = () => (context ??= new AudioContext());
/** Browsers let a page sound only after a click or a key, and a phone silences it again when it sleeps. */
for (const kind of ["click", "keydown"]) addEventListener(kind, () => { if (context && context.state !== "running") context.resume(); }, true);
const loudest = (buffer) => buffer.getChannelData(0).reduce((most, v) => Math.max(most, Math.abs(v)), 0);

/** A sound's shape, on the time and loudness scale it shares with the one beside it. */
export function drawSound(canvas, buffer, { time = -1, whole = buffer.duration, peak = loudest(buffer), is_heard = true } = {}) {
	const { clientWidth: width, clientHeight: height } = canvas;
	canvas.width = width * devicePixelRatio;
	canvas.height = height * devicePixelRatio;
	const pen = canvas.getContext("2d");
	pen.scale(devicePixelRatio, devicePixelRatio);
	const samples = buffer.getChannelData(0);
	const step = 5, per = ((whole / width) * step * buffer.sampleRate) | 0;
	for (let x = 0; x < width; x += step) {
		const from = (x / step) * per;
		let most = 0;
		for (let i = from; i < Math.min(from + per, samples.length); i++) most = Math.max(most, Math.abs(samples[i]));
		const tall = Math.max(2, (most / peak) * height * 0.92);
		pen.fillStyle = is_heard && (x / width) * whole <= time ? "#ffc58a" : is_heard ? "#e9e7e2" : "#85837d";
		if (from < samples.length) pen.fillRect(x, (height - tall) / 2, 3, tall);
	}
}
export const decode = async (address) => speaker().decodeAudioData(await (await fetch(address)).arrayBuffer());

export class Viewer {
	/** `addressOf(side, view)` gives a side's file. */
	constructor(box, addressOf) {
		Object.assign(this, { box, addressOf, turned: IN_FRONT, cut: 50, heard: 0, speed: 1, parts: [], stop: new AbortController() });
	}

	/** Shows a view of each side, side by side or one over the other. The side "reference" is what all of them were to match. */
	async show(view, sides, is_over = false) {
		this.end();
		const { signal } = (this.stop = new AbortController());
		this.view = view;
		this.is_over = is_over && CAN_LIE_OVER.includes(view.kind) && sides.length === 2;
		this.box.className = `viewer ${view.kind} ${this.is_over ? "over" : ""}`;
		this.box.dataset.count = sides.length;
		const panes = sides.map((side) => make("div", { className: `pane ${side === "reference" ? "reference" : ""}` }));
		this.box.replaceChildren(...panes);
		const kindOf = (side) => (side === "reference" && (view.kind === "turn" || view.kind === "cutout") ? "picture" : view.kind);
		this.parts = sides.map((side, i) => ({ pane: panes[i], ...KINDS[kindOf(side)](panes[i], this.addressOf(side, view), view) }));
		if (this.is_over) this.addLine(signal);
		if (view.kind === "turn") this.letTurn(signal);
		if (SAYS[view.kind]) this.letZoom(signal);
		if (SAYS[view.kind] && !this.is_known) this.box.append(make("p", { className: "hint" }, SAYS[view.kind]));
		this.box.addEventListener("pointerdown", () => { this.is_known = true; this.box.querySelector(".hint")?.remove(); }, { signal });
		if (view.kind === "video" || view.kind === "sound") await this.letPlay(signal);
	}
	end() {
		this.stop.abort();
		cancelAnimationFrame(this.ticking);
		for (const part of this.parts) part.end?.();
		this.is_playing = false;
	}

	addLine(signal) {
		const line = make("div", { className: "line", tabIndex: 0, role: "slider", ariaLabel: "Show more of the left or the right one", ariaValueMin: 4, ariaValueMax: 96 }, make("span"));
		const move = (to) => { this.cut = Math.min(96, Math.max(4, to)); this.box.style.setProperty("--cut", `${this.cut}%`); line.ariaValueNow = Math.round(this.cut); };
		drag(line, signal, (event) => { const { left, width } = this.box.getBoundingClientRect(); move(((event.clientX - left) / width) * 100); });
		line.addEventListener("keydown", (event) => { const way = arrow(event); if (way) { event.stopPropagation(); move(this.cut + way * 4); } }, { signal });
		move(this.cut);
		this.box.append(line);
	}

	letTurn(signal) {
		const turn = (to) => { this.turned = to; const frame = ((Math.round(to) % FRAMES) + FRAMES) % FRAMES; for (const part of this.parts) part.turn?.(frame); };
		let from = 0;
		drag(this.box, signal, (event, start) => turn(from - (event.clientX - start.clientX) / 9), () => { from = this.turned; });
		this.box.addEventListener("keydown", (event) => { const way = arrow(event); if (way) turn(this.turned + way * 2); }, { signal });
		turn(this.turned);
	}

	letZoom(signal) {
		const aim = (event) => {
			const { left, top, width, height } = (this.is_over ? this.box : (document.elementFromPoint(event.clientX, event.clientY)?.closest(".pane") ?? this.parts[0].pane)).getBoundingClientRect();
			this.box.style.setProperty("--x", `${((event.clientX - left) / width) * 100}%`);
			this.box.style.setProperty("--y", `${((event.clientY - top) / height) * 100}%`);
		};
		let down;
		this.box.addEventListener("pointerdown", (event) => { down = event; }, { signal });
		this.box.addEventListener("click", (event) => { // A drag is no click.
			if (event.target.closest(".line") || Math.hypot(event.clientX - (down?.clientX ?? event.clientX), event.clientY - (down?.clientY ?? event.clientY)) > 5) return;
			const reference = this.view.kind === "turn" && event.target.closest(".reference");
			if (reference) return void reference.classList.toggle("large");
			aim(event);
			this.box.classList.toggle("zoomed");
		}, { signal });
		this.box.addEventListener("pointermove", (event) => { if (this.box.classList.contains("zoomed") && !event.target.closest(".line")) aim(event); }, { signal });
	}

	async letPlay(signal) {
		const { view, parts } = this;
		const play = make("button", { className: "play", ariaLabel: "Play", disabled: true });
		const range = make("input", { type: "range", min: 0, step: 0.01, value: 0, ariaLabel: "Time" });
		const clock = make("span", { className: "clock" });
		const bar = make("div", { className: "transport" }, play, range, clock);
		const hears = view.kind === "sound" || view.has_sound ? parts.map((part, i) => {
			const button = make("button", { className: "hear", textContent: "Hear this one" });
			button.addEventListener("click", () => { this.hear(i); if (!this.is_playing) this.play(view.kind === "sound" ? 0 : this.time); }, { signal });
			part.pane.append(button);
			return button;
		}) : [];
		if (view.kind === "video") {
			const speeds = make("select", { ariaLabel: "Speed" }, ...[1, 0.5, 0.25].map((v) => new Option(v === 1 ? "Full speed" : v === 0.5 ? "Half speed" : "Quarter speed", v, false, v === this.speed)));
			speeds.addEventListener("change", () => { this.speed = Number(speeds.value); if (this.is_playing) this.play(this.time); }, { signal });
			bar.append(speeds);
		}
		this.box.append(bar);
		try {
			await Promise.all(parts.map((part) => part.ready));
		} catch {
			clock.textContent = "Could not load it. Reload the page.";
			return;
		}
		if (signal.aborted) return;
		const whole = Math.max(...parts.map((part) => part.duration()));
		const peak = view.kind === "sound" ? Math.max(...parts.map((part) => part.loudest())) : 1;
		range.max = whole;
		play.disabled = false;
		this.time = 0;
		const draw = () => {
			for (const part of parts) part.at(this.time, whole, peak);
			range.value = this.time;
			clock.textContent = `${seconds(this.time)} of ${seconds(whole)}`;
		};
		const tick = (now) => {
			this.time += Math.min(0.1, (now - this.last) / 1000) * this.speed;
			this.last = now;
			if (this.time >= whole) { if (view.kind === "sound") return this.pause(0); this.play(0); return; }
			draw();
			this.ticking = requestAnimationFrame(tick);
		};
		this.play = (time) => {
			for (const part of parts) part.pause();
			cancelAnimationFrame(this.ticking);
			if (view.kind === "sound") { this.speed = 1; speaker().resume(); }
			this.time = time >= whole ? 0 : time;
			this.is_playing = true;
			play.ariaLabel = "Pause";
			play.classList.add("on");
			for (const part of parts) part.play(this.time, this.speed);
			this.last = performance.now();
			this.ticking = requestAnimationFrame(tick);
		};
		this.pause = (time = this.time) => {
			for (const part of parts) part.pause();
			cancelAnimationFrame(this.ticking);
			this.is_playing = false;
			this.time = time;
			play.ariaLabel = "Play";
			play.classList.remove("on");
			draw();
		};
		this.hear = (which) => {
			this.heard = Math.min(which, parts.length - 1);
			const can_sound = hears.length > 0 && (view.kind === "sound" || speaker().state === "running");
			parts.forEach((part, i) => { const is_heard = can_sound && i === this.heard; part.hear(is_heard, this.time); part.pane.classList.toggle("heard", is_heard); if (hears[i]) hears[i].textContent = is_heard ? "You hear this one" : "Hear this one"; });
			if (!this.is_playing) draw();
		};
		play.addEventListener("click", () => this.toggle(), { signal });
		range.addEventListener("input", () => { const { is_playing } = this; this.pause(Number(range.value)); if (is_playing) this.play(this.time); }, { signal });
		addEventListener("resize", () => { if (!this.is_playing) draw(); }, { signal });
		this.hear(this.heard);
		if (hears.length) speaker().addEventListener("statechange", () => this.hear(this.heard), { signal });
		if (view.kind === "video" && !matchMedia("(prefers-reduced-motion: reduce)").matches) this.play(0);
	}
	/** Plays or pauses, where the view has time. */
	toggle() {
		if (this.view.kind !== "video" && this.view.kind !== "sound") return;
		if (this.is_playing) this.pause();
		else this.play?.(this.time);
	}
}

/** A judge's words with the two results' names for its "A" and "B". An "A" before another word than a verb is an article. */
export const withNames = (reason, a, b) => reason.replace(/\bA(?='s\b|,| (?:[a-z]+s|had|may|would|still|also|and B|or B)\b)/g, a).replace(/\bB\b/g, b);
/** Fades a row at the end where it goes on past its box. */
export function fades(...boxes) {
	for (const box of boxes) {
		const look = () => { box.classList.toggle("goes-on", box.scrollLeft + box.clientWidth < box.scrollWidth - 3); box.classList.toggle("came-from", box.scrollLeft > 3); };
		box.addEventListener("scroll", look, { passive: true });
		new ResizeObserver(look).observe(box);
		look();
	}
}

const arrow = (event) => { const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key]; if (way) event.preventDefault(); return way; };
export function drag(node, signal, move, begin = () => {}) {
	node.addEventListener("pointerdown", (start) => {
		if (start.button || (node !== start.target.closest(".line") && start.target.closest(".line, button, input, select"))) return;
		begin(start);
		node.setPointerCapture(start.pointerId);
		const moved = (event) => move(event, start);
		node.addEventListener("pointermove", moved, { signal });
		node.addEventListener("lostpointercapture", () => node.removeEventListener("pointermove", moved), { once: true });
	}, { signal });
}
