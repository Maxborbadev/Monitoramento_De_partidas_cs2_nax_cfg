import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appData = process.env.APPDATA;
if (!appData) throw new Error('Não encontrei a pasta AppData do usuário no Windows.');

const configPath = path.join(appData, 'PhoneBox', 'config.json');
const htmlPath = path.join(projectRoot, 'phonebox', 'centro-de-comando-cs2.html');
if (!fs.existsSync(configPath)) {
  console.log('Configuração do PhoneBox ainda não existe. Adicione um widget HTML e rode Sincronizar-Painel-CS2.cmd.');
  process.exit(0);
}

const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const html = fs.readFileSync(htmlPath, 'utf8');
const matches = (config.pages ?? [])
  .flatMap((page) => page.widgets ?? [])
  .filter((widget) => widget.type === 'html'
    && (widget.options?.html?.includes('NAX LIVE MATCH') || widget.options?.html?.includes('data-product="borbadev-cs2"')));

if (matches.length === 0) {
  console.log('Widget do Centro de Comando CS2 não encontrado. Adicione um widget HTML personalizado e rode Sincronizar-Painel-CS2.cmd.');
  process.exit(0);
}
if (matches.length > 1) throw new Error(`Encontrei ${matches.length} widgets do Centro de Comando CS2; mantenha somente um ou sincronize manualmente.`);

const backupPath = `${configPath}.borbadev-cs2-backup`;
if (!fs.existsSync(backupPath)) fs.copyFileSync(configPath, backupPath);
matches[0].options.html = html;
fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
console.log('Painel Centro de Comando CS2 sincronizado no PhoneBox.');
