import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appData = process.env.APPDATA;
if (!appData) throw new Error('Não encontrei a pasta AppData do usuário no Windows.');

const configPath = path.join(appData, 'PhoneBox', 'config.json');
const htmlPath = path.join(projectRoot, 'phonebox', 'nax-cs2.html');
if (!fs.existsSync(configPath)) {
  console.log('Configuração do PhoneBox ainda não existe. Adicione um widget HTML e rode Sincronizar-Painel-NAX-CS2.cmd.');
  process.exit(0);
}

const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const html = fs.readFileSync(htmlPath, 'utf8');
const matches = (config.pages ?? [])
  .flatMap((page) => page.widgets ?? [])
  .filter((widget) => widget.type === 'html' && widget.options?.html?.includes('NAX LIVE MATCH'));

if (matches.length === 0) {
  console.log('Widget NAX não encontrado. Adicione um widget HTML personalizado no PhoneBox e rode Sincronizar-Painel-NAX-CS2.cmd.');
  process.exit(0);
}
if (matches.length > 1) throw new Error(`Encontrei ${matches.length} widgets NAX; mantenha somente um ou sincronize manualmente.`);

const backupPath = `${configPath}.nax-cs2-backup`;
if (!fs.existsSync(backupPath)) fs.copyFileSync(configPath, backupPath);
matches[0].options.html = html;
fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
console.log('Painel Centro de Comando NAX-CS2 sincronizado no PhoneBox.');
