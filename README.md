# Ferra CLI

Schedule social media posts on [Ferra](https://tryferra.co) from your terminal, or let your AI agent do it.

## Install

```bash
npm install -g @tryferra/cli
```

## Log in

```bash
ferra auth:login
```

Paste your API key from Ferra: **Settings > Agents / Dev > API Key**.

On a server or in CI, set it instead:

```bash
export FERRA_API_KEY="your_api_key"
```

## Use it

```bash
ferra integrations:list                       # your connected channels
ferra upload image.jpg                        # upload media, returns a URL
ferra posts:create -c "Hello" -i "<channel-id>" -s "2026-12-01T10:00:00Z"
ferra posts:list
ferra --help                                  # every command
```

## AI agent skill

Teach your AI agent (Claude Code, Cursor, Codex and others) to use the CLI:

```bash
npx skills add TryPromptLab/ferra-cli
```

## License

AGPL-3.0. Based on [postiz-agent](https://github.com/gitroomhq/postiz-agent) by Nevo David.
