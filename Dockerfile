# VaultKeepR MCP server, packaged for directory introspection (Glama).
#
# The server is a thin stdio wrapper: it starts with no configuration, no
# secret and no paired machine. `tools/list` answers immediately; the tools
# themselves only work once a mandate is paired on the host.
#
# Pinned versions: the container must be reproducible, so no `latest`.
FROM node:20-slim

LABEL org.opencontainers.image.title="VaultKeepR MCP Agent" \
      org.opencontainers.image.description="MCP server for VaultKeepR agent mandates: list the mandate scope and run allowlisted commands, never returning a secret value." \
      org.opencontainers.image.url="https://vaultkeepr.xyz" \
      org.opencontainers.image.source="https://github.com/VaultKeepR/vaultkeepr-public" \
      org.opencontainers.image.licenses="MIT"

# @vaultkeepr/mcp-agent is the server (bin: vaultkeepr-mcp).
# @vaultkeepr/agent-cli provides the `vaultkeepr-agent` binary the server
# delegates to; it is optional at introspection time but keeps the image
# usable once a mandate is paired. Neither package needs a secret to install.
ARG MCP_AGENT_VERSION=0.1.0
ARG AGENT_CLI_VERSION=0.3.0

RUN npm install --global --no-audit --no-fund \
      "@vaultkeepr/mcp-agent@${MCP_AGENT_VERSION}" \
      "@vaultkeepr/agent-cli@${AGENT_CLI_VERSION}" \
    && npm cache clean --force

# The node image ships an unprivileged `node` user; run as it.
USER node
WORKDIR /home/node

# No configuration is baked in. Optional, non-secret overrides:
#   VK_AGENT_CLI_BIN  absolute path to the vaultkeepr-agent binary
#                     (defaults to `vaultkeepr-agent` on PATH).
# A paired mandate, when needed, is mounted at runtime, never in the image.

ENTRYPOINT ["vaultkeepr-mcp"]
