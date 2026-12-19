import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// [142차수] 빌드 번호 = 빌드(또는 dev 서버) 시작 시각(ISO 문자열).
//   · 앱 코드에는 __BUILD_ID__ 로 박히고(define) · 같은 값이 public/version.json 에도 쓰인다(buildStart — dev 때도 돈다).
//   · [212차수] 배포본에는 첫 화면에 필요한 파일 목록도 넣는다. HTML과 파일이 준비돼야 자동 적용한다.
//   · public/version.json 은 빌드마다 새로 만들어지는 파일이라 깃에 넣지 않는다(.gitignore).
const BUILD_ID = new Date().toISOString();
const edition = Number(readFileSync('src/core/config.jsx','utf8').match(/STUDENT_APP_BUILD\s*=\s*"학생앱 (\d+)차수/)?.[1]);
if (!edition) throw new Error('Missing student edition');
function versionJsonPlugin() {
  return {
    name: 'maple-version-json',
    buildStart() {
      mkdirSync('public', { recursive: true });
      writeFileSync('public/version.json', JSON.stringify({ build: BUILD_ID, edition }) + '\n');
    },
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: { name: 'maple-build', content: BUILD_ID }, injectTo: 'head' }];
    },
    writeBundle({ dir }, bundle) {
      // 시작 경로(main → tablet → App)와 정적 의존성만 확인한다. PDF 등 나중에 여는 기능은 제외한다.
      const assets = new Set();
      function add(file) {
        if (assets.has('/' + file)) return;
        const item = bundle[file];
        if (!item) throw new Error('Missing startup asset ' + file);
        assets.add('/' + file);
        if (item.type !== 'chunk') return;
        item.imports.forEach(add);
        item.viteMetadata?.importedCss?.forEach(add);
      }
      for (const item of Object.values(bundle)) {
        if (item.type === 'chunk' && (item.isEntry || item.name === 'App' || item.name === 'tablet')) add(item.fileName);
      }
      if (![...assets].some(p => p.startsWith('/assets/App-') && p.endsWith('.js'))) {
        throw new Error('Missing App startup bundle');
      }
      writeFileSync(join(dir, 'version.json'), JSON.stringify({ build: BUILD_ID, edition, assets: [...assets] }) + '\n');
    },
  };
}

export default defineConfig({
  plugins: [react(), versionJsonPlugin()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
});
