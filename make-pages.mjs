// Copies the runs from the eval's results folder and writes a page for each one, and an index.
//
//   node make-pages.mjs <results folder>
import {copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const results = process.argv[2];
const batches = [
	['head-to-head', 'Today’s tool against the best version', 'Opus 5.6 and Sonnet 5.6, five tries each, run at the same time.'],
	['second', 'Nine versions', 'Opus 5.6 and Sonnet 5.6, three tries each. <code>combined-drag</code> ran a little later than the rest.'],
	['wait-argument', 'Who decides how long to wait', '<code>waits</code> always waits, <code>wait-argument</code> lets Claude pass <code>wait_ms</code>. Opus 5.6 and Sonnet 5.6, three tries each, run at the same time.'],
	['first', 'The first four versions', 'Opus 5.6 and Sonnet 5.6, three tries each.'],
	['form', 'The form, ten tries each', 'Sonnet 5.6.'],
	['haiku', 'Haiku 5.5', 'All versions, three tries each.'],
];
const taskNames = {
	'open-app': 'Open an app', 'find-page': 'Find a page', 'fill-form': 'Fill in a form', 'change-setting': 'Change a setting', 'move-files': 'Move files',
};
const modelNames = {'claude-opus-5-6': 'Opus 5.6', 'claude-sonnet-5-6': 'Sonnet 5.6', 'claude-haiku-5-5': 'Haiku 5.5'};

const escape = (text) => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, '\t')}\n`);
const page = (title, depth, body) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)}</title><link rel="stylesheet" href="${'../'.repeat(depth)}style.css"></head>
<body>
${body}
</body></html>
`;

/** "left_click 571, 231" instead of the JSON Claude sent. */
function shortCall({name, input}) {
	const {action, ...rest} = input;
	if (rest.start_coordinate) {
		return `${action ?? name} ${rest.start_coordinate.join(', ')} → ${rest.coordinate?.join(', ')}`;
	}

	const values = Object.entries(rest).map(([key, value]) => {
		if (Array.isArray(value)) {
			return value.join(', ');
		}

		return key === 'text' ? `“${value}”` : `${key} ${value}`;
	});
	return [action ?? name, ...values].join(' ');
}

function blockLines(role, block) {
	if (block.type === 'thinking') {
		return block.thinking ? [`<p class="thinking">${escape(block.thinking)}</p>`] : [];
	}

	if (block.type === 'text') {
		return [`<p class="${role}">${escape(block.text)}</p>`];
	}

	if (block.type === 'tool_use') {
		return [`<p class="call"><code>${escape(shortCall(block))}</code></p>`];
	}

	return block.content.flatMap((part) => {
		if (part.type === 'image') {
			return [`<img src="${escape(part.source.file)}" alt="Screenshot" loading="lazy">`];
		}

		// "ok" and the size of a screenshot don't tell a reader anything
		return !block.is_error && /^\{\s*("ok": ?true|"image_width")/.test(part.text) ? [] : [`<pre${block.is_error ? ' class="error"' : ''}>${escape(part.text)}</pre>`];
	});
}

const seconds = (run) => run.modelSeconds + run.toolSeconds;

function runPage(run, messages, title) {
	const lines = messages.slice(1).flatMap(({role, content}) => (typeof content === 'string' ? [{type: 'text', text: content}] : content).flatMap((block) => blockLines(role, block)));
	return page(title, 3, `<p><a href="../../../index.html">All runs</a></p>
<h1>${escape(title)}</h1>
<p><b class="${run.pass ? 'pass' : 'fail'}">${run.pass ? 'Passed' : 'Failed'}</b> · ${run.calls.length} calls · ${Math.round(seconds(run))} s · $${run.cost.toFixed(3)}</p>
<blockquote>${escape(messages[0].content)}</blockquote>
${lines.join('\n')}`);
}

/** The long signature on a thinking block only means something to the API. */
const withoutSignatures = (messages) => messages.map(({role, content}) => ({
	role,
	content: typeof content === 'string' ? content : content.map(({signature, ...block}) => block),
}));

const sections = [];
let total = 0;
for (const [batch, title, about] of batches) {
	const folder = join(results, batch);
	if (!existsSync(folder)) {
		continue;
	}

	const runs = readdirSync(folder).filter((name) => existsSync(join(folder, name, 'run.json'))).map((name) => ({name, record: readJson(join(folder, name, 'run.json'))}));
	total += runs.length;
	for (const {name, record} of runs) {
		const from = join(folder, name);
		const to = join('runs', batch, name);
		mkdirSync(to, {recursive: true});
		const messages = withoutSignatures(readJson(join(from, 'messages.json')));
		writeJson(join(to, 'messages.json'), messages);
		writeJson(join(to, 'run.json'), record);
		for (const file of readdirSync(from).filter((entry) => entry.endsWith('.png'))) {
			copyFileSync(join(from, file), join(to, file));
		}

		writeFileSync(join(to, 'index.html'), runPage(record, messages, `${record.shape}, ${modelNames[record.model]}, ${taskNames[record.task].toLowerCase()}, try ${record.attempt}`));
	}

	const tasks = Object.keys(taskNames).filter((task) => runs.some(({record}) => record.task === task));
	const shapes = [...new Set(runs.map(({record}) => record.shape))].sort();
	const groups = shapes.flatMap((shape) => Object.keys(modelNames).map((model) => runs.filter(({record}) => record.shape === shape && record.model === model))).filter((group) => group.length > 0);
	const rows = groups.map((group) => {
		const records = group.map(({record}) => record);
		const tries = (task) => group.filter(({record}) => record.task === task).sort((a, b) => a.record.attempt - b.record.attempt).map(({name, record}) => `<a class="${record.pass ? 'pass' : 'fail'}" href="runs/${batch}/${name}/index.html">${record.attempt}</a>`).join(' ');
		const cells = [records[0].shape, modelNames[records[0].model], `${records.filter((run) => run.pass).length}/${records.length}`, mean(records.map((run) => run.calls.length)).toFixed(1), mean(records.map(seconds)).toFixed(0), `$${mean(records.map((run) => run.cost)).toFixed(3)}`, ...tasks.map(tries)];
		return `<tr>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`;
	});
	const header = ['Version', 'Model', 'Passed', 'Calls', 'Seconds', 'Cost', ...tasks.map((task) => taskNames[task])];
	sections.push(`<h2>${escape(title)}</h2>
<p>${about}</p>
<div class="wide"><table>
<tr>${header.map((name) => `<th>${name}</th>`).join('')}</tr>
${rows.join('\n')}
</table></div>`);
}

writeFileSync('style.css', `:root { color-scheme: light dark; }
body { font: 16px/1.5 system-ui, sans-serif; max-width: 960px; margin: 2rem auto; padding: 0 1rem; }
h1 { font-size: 1.5rem; }
h2 { font-size: 1.15rem; margin-top: 2.5rem; }
.wide { overflow-x: auto; }
table { border-collapse: collapse; font-size: .9rem; white-space: nowrap; }
th, td { text-align: left; padding: .3rem .75rem .3rem 0; border-bottom: 1px solid light-dark(#ddd, #444); }
td a { padding: 0 .2rem; }
.pass { color: light-dark(#0a7b34, #5fd38a); }
.fail { color: light-dark(#c62828, #ff8a80); font-weight: bold; }
blockquote { margin: 1rem 0; padding: .75rem 1rem; background: light-dark(#f4f4f4, #2a2a2a); }
img { max-width: 100%; border: 1px solid light-dark(#ccc, #555); margin: .25rem 0 1.25rem; }
.call { margin: .5rem 0; }
code, pre { font-size: .9rem; }
pre { white-space: pre-wrap; }
.thinking { color: light-dark(#666, #aaa); font-style: italic; }
.error { color: light-dark(#c62828, #ff8a80); }
`);
writeFileSync('index.html', page('Which computer tool works best for Claude?', 0, `<h1>Which computer tool works best for Claude?</h1>
<p>Claude got five small tasks on a Linux desktop, with different versions of the tool from <a href="https://github.com/domdomegg/computer-use-mcp">computer-use-mcp</a>. <a href="https://github.com/Bortlesboat/computer-use-toolset-eval">What came out, and what each version changes.</a></p>
<p>The numbers under each task are the runs. Open one to see everything Claude saw and did.</p>
${sections.join('\n')}`));
console.log(`${total} runs`);
