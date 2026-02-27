# 🍅 PomoBlocker

Extensão para Google Chrome que combina o **método Pomodoro** com **bloqueio de sites**, ajudando você a manter o foco durante seus ciclos de estudo ou trabalho.

## ✨ Funcionalidades

- **Timer Pomodoro configurável** — defina os tempos de foco, descanso curto e descanso longo de acordo com sua preferência
- **Ciclos automáticos** — transição automática entre as fases (foco → descanso curto → foco → ... → descanso longo)
- **Bloqueio de sites** — crie uma lista de sites que serão bloqueados durante o modo foco (ex: YouTube, Instagram, Twitter)
- **Página de bloqueio** — ao tentar acessar um site bloqueado durante o foco, uma página motivacional é exibida com o tempo restante
- **Notificações** — alertas sonoros e visuais avisam quando cada fase termina
- **Badge no ícone** — mostra os minutos restantes e muda de cor conforme a fase atual

## 🎯 Como funciona o Pomodoro

O método Pomodoro divide o trabalho em ciclos:

1. **Foco** (padrão: 25 min) — concentre-se na tarefa, sites da lista ficam bloqueados
2. **Descanso curto** (padrão: 5 min) — faça uma pausa rápida
3. **Repita** os passos 1-2
4. **Descanso longo** (padrão: 15 min) — após 4 ciclos de foco, descanse mais

Todos os tempos e o número de ciclos são personalizáveis.

## 🚀 Instalação

### Modo desenvolvedor (local)

1. Faça o download ou clone este repositório
2. Abra `chrome://extensions/` no Google Chrome
3. Ative o **Modo do desenvolvedor** (toggle no canto superior direito)
4. Clique em **Carregar sem compactação**
5. Selecione a pasta do projeto

### Chrome Web Store

*Em breve*

## 🛠️ Tecnologias

- **Manifest V3** — formato moderno de extensões Chrome
- **Chrome Alarms API** — timer confiável que funciona mesmo com o navegador em segundo plano
- **Chrome DeclarativeNetRequest API** — bloqueio de sites sem afetar a performance
- **Chrome Notifications API** — notificações nativas do sistema
- **Chrome Storage API** — persistência local de configurações

## 📁 Estrutura do Projeto

```
PomoBlocker/
├── manifest.json      # Configuração da extensão
├── background.js      # Service worker (timer + bloqueio)
├── popup.html         # Interface do popup
├── popup.css          # Estilos do popup
├── popup.js           # Lógica do popup
├── blocked.html       # Página de bloqueio
├── blocked.css        # Estilos da página de bloqueio
├── blocked.js         # Lógica da página de bloqueio
└── icons/             # Ícones da extensão
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

## 📄 Licença

Este projeto é de uso livre.
