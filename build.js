#!/usr/bin/env node

import * as esbuild from 'esbuild';
import { readFileSync } from 'fs';
import { writeFile } from 'fs/promises';
import less from 'less';
import cssnano from 'cssnano';
import chokidar from 'chokidar';
import path from 'path';
import postcss from 'postcss';

const LIB_FILES = [
  'lib/bootstrap/v3/js/jquery.js',
  'lib/bootstrap/v3/js/bootstrap.min.js',
  'node_modules/jszip/dist/jszip.min.js',
  'lib/epub.js/dist/epub.js',
  'node_modules/localforage/dist/localforage.js',
  'lib/jquery.mobile.custom.js',
  'lib/hyphen/en-us.js',
  'lib/hyphen/hyphen.js',
  'lib/hyphen/ru.js',
];

// top level files
const LESS_FILES = [
	"css/app.less",
	"css/reader_iframe.less"
]

const JS_FILES = [
	'src/csrf.js',
	'src/app.js',
	'src/swipes.js',
	'src/reader.js'
];

async function buildLibs() {
	console.log('building libs...');

  const content = LIB_FILES.map(f => readFileSync(f, 'utf8')).join('\n');

  await esbuild.build({
    stdin: { contents: content, resolveDir: process.cwd(), loader: 'js' },
    bundle: false,
		minify: true,
    outfile: 'dist/app-libs.min.js',
    logLevel: 'silent',
  });

	console.log('libs build done.');
}

async function buildApp() {
	console.log('building app...');

  const content = JS_FILES.map(f => readFileSync(f, 'utf8')).join('\n');

  await esbuild.build({
    stdin: { contents: content, resolveDir: process.cwd(), loader: 'js' },
    bundle: false,
		minify: true,
    outfile: 'dist/app.min.js',
    logLevel: 'silent',
  });

	console.log('app build done.');
}

async function buildCSSfile(file) {
	try {
		console.log(`building css file: ${file}...`);

		const source = readFileSync(file, 'utf-8');

		const lessResult = await less.render(source, {
			paths: [path.dirname(file)]
		});

		const outputFile = "dist/" +  path.basename(file.replace(/\.less$/, '.min.css'));
		const minified = await postcss([cssnano]).process(lessResult.css, { from: outputFile });

		await writeFile(outputFile, minified.css);

	} catch (e) {
		console.warn(`css build failed for ${file}: `, e.message || e);
	}
}

async function buildCSS() {
	console.log('building css...');

	await Promise.all(LESS_FILES.map((file) => buildCSSfile(file)));
}

async function build() {
	console.log('performing full build...');

	await buildLibs();
	await buildApp();
	await buildCSS();

	console.log('build done.');
}

await build();

const isWatch = process.argv.includes('--watch') || process.argv.includes('-w');

if (isWatch) {
	console.log('watching for changes...');

	chokidar.watch(LIB_FILES, { ignoreInitial: true })
		.on('change', () => { buildLibs(); });

	chokidar.watch(['src/**/*.js'], { ignoreInitial: true })
		.on('change', () => { buildApp(); });

	chokidar.watch(['css/**/*.less'], { ignoreInitial: true })
		.on('change', () => { buildCSS(); });
}
