# Étape 1 : build Vite (le DSN GlitchTip du front est figé dans le JS au moment du build)
FROM node:26-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG VITE_GLITCHTIP_DSN=""
ENV VITE_GLITCHTIP_DSN=$VITE_GLITCHTIP_DSN
ARG VITE_GLITCHTIP_URL=""
ENV VITE_GLITCHTIP_URL=$VITE_GLITCHTIP_URL
RUN npm run build

# Étape 2 : nginx sert les fichiers statiques et fait reverse proxy vers le backend
FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
