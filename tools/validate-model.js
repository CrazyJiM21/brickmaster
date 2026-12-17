const { catalog } = require('./model');
const args = process.argv.slice(2);
const files = args.filter(arg => arg !== '--json');
const { entries, errors } = catalog(files.length ? files : undefined);
const reports = entries.map(entry => entry.report);
const ok = errors.length === 0;
if (args.includes('--json')) {
    console.log(JSON.stringify({ ok, reports, errors }, null, 2));
} else {
    for (const r of reports) {
        console.log(r.id, r.tier, r.size.join('×'), r.pieces, 'pieces,', r.steps, 'steps,', r.colors, 'colors');
        for (const warning of r.warnings) console.warn('  Warning:', warning);
    }
    for (const error of errors) console.error(error.file, error.message);
    console.log(ok ? 'PASS' : 'FAIL', reports.length, 'valid,', errors.length, 'errors');
}
if (!ok) process.exitCode = 1;
