# VaultKeepR MCP server, packaged for directory introspection (Glama).
#
# The server is a thin stdio wrapper: it starts with no configuration, no
# secret and no paired machine. `tools/list` answers immediately; the tools
# themselves only work once a mandate is paired on the host.
#
# Pinned versions: the container must be reproducible, so no `latest` and the
# base image is pinned by its multi-arch digest (node:20-slim).
FROM node:20-slim@sha256:2cf067cfed83d5ea958367df9f966191a942351a2df77d6f0193e162b5febfc0

LABEL org.opencontainers.image.title="VaultKeepR MCP Agent" \
      org.opencontainers.image.description="MCP server for VaultKeepR agent mandates: list the mandate scope and run allowlisted commands, never returning a secret value." \
      org.opencontainers.image.url="https://vaultkeepr.xyz" \
      org.opencontainers.image.source="https://github.com/VaultKeepR/vaultkeepr-public" \
      org.opencontainers.image.licenses="MIT"

# @vaultkeepr/mcp-agent is the server (bin: vaultkeepr-mcp).
# @vaultkeepr/agent-cli provides the `vaultkeepr-agent` binary the server
# delegates to; it is optional at introspection time but keeps the image
# usable once a mandate is paired. Neither package needs a secret to install.
# Versions and transitive dependencies are locked by package-lock.json, and
# `npm ci` verifies every tarball against its integrity hash.
WORKDIR /opt/vaultkeepr-mcp
COPY docker/mcp-agent/package.json docker/mcp-agent/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
    && npm cache clean --force
ENV PATH="/opt/vaultkeepr-mcp/node_modules/.bin:${PATH}"

# The node image ships an unprivileged `node` user; run as it.
USER node
WORKDIR /home/node

# No configuration is baked in. Optional, non-secret overrides:
#   VK_AGENT_CLI_BIN  absolute path to the vaultkeepr-agent binary
#                     (defaults to `vaultkeepr-agent` on PATH).
# A paired mandate, when needed, is mounted at runtime, never in the image.

ENTRYPOINT ["vaultkeepr-mcp"]
