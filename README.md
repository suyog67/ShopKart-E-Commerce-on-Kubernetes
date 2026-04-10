# ShopKart — E-Commerce on Kubernetes

A production-style e-commerce application built from scratch and deployed on Kubernetes using Helm.

**Stack:** Node.js · Express · MySQL · Redis · Nginx · Docker · Kubernetes · Helm · Minikube

---

## Architecture

```
Browser
  └── Ingress (nginx)
        ├── / ──────────────► Frontend (Nginx + HTML/JS)  [2 replicas]
        └── /api-service ───► Backend (Node.js API)       [2 replicas, HPA]
                                    ├── MySQL  (StatefulSet + PVC)
                                    └── Redis  (session cache)
```

**Kubernetes objects used:**

| Object | Purpose |
|---|---|
| `Deployment` | Frontend and Backend (stateless) |
| `StatefulSet` | MySQL (stateful, ordered pod identity) |
| `PersistentVolumeClaim` | MySQL data survives pod restarts |
| `HorizontalPodAutoscaler` | Auto-scales Backend on CPU > 60% |
| `Ingress` | Single entry point, routes to frontend/backend |
| `ConfigMap` | Non-sensitive env vars (DB host, port, etc.) |
| `Secret` | Sensitive credentials (DB password) |
| `Service (ClusterIP)` | Internal service discovery |
| `Namespace` | Isolates all resources under `shopkart` |
| `readinessProbe` | K8s waits for app ready before sending traffic |
| `livenessProbe` | K8s restarts unhealthy pods automatically |
| `resourceRequests/Limits` | Prevents any pod from starving the node |

---

## Prerequisites

- [Docker](https://docs.docker.com/get-docker/)
- [Minikube](https://minikube.sigs.k8s.io/docs/start/)
- [kubectl](https://kubernetes.io/docs/tasks/tools/)
- [Helm v3](https://helm.sh/docs/intro/install/)

---

## Quick Start

### 1. Start Minikube

```bash
minikube start --driver=docker --memory=5120 --cpus=4
minikube addons enable ingress
minikube addons enable metrics-server
```

### 2. Build Docker images inside Minikube

```bash
# Point your shell to minikube's docker daemon
eval $(minikube docker-env)

# Build both images
docker build -t shopkart-backend:latest ./backend
docker build -t shopkart-frontend:latest ./frontend
```

### 3. Deploy with Helm

```bash
# Deploy to default (prod-like) environment
helm install shopkart ./helm/shopkart

# OR deploy with dev overrides (1 replica, no HPA, fewer resources)
helm install shopkart ./helm/shopkart -f ./helm/shopkart/values-dev.yaml
```

### 4. Add hosts entry

```bash
echo "$(minikube ip) shopkart.local" | sudo tee -a /etc/hosts
```

### 5. Open the app

Visit **http://shopkart.local** in your browser.

---

## Alternative — Raw Manifests (without Helm)

```bash
kubectl apply -f k8s/manifests/
kubectl get pods -n shopkart -w
```

---

## Alternative — Local Docker Compose (no Kubernetes)

```bash
docker-compose up --build
# Frontend: http://localhost:8080
# Backend API: http://localhost:3000
```

---

## Useful Commands

```bash
# Check all pods
kubectl get pods -n shopkart

# Watch pods come up
kubectl get pods -n shopkart -w

# Check HPA status
kubectl get hpa -n shopkart

# View backend logs
kubectl logs -l app=backend -n shopkart --tail=50

# Exec into backend pod
kubectl exec -it deploy/backend -n shopkart -- sh

# Describe a pod (debug CrashLoopBackOff)
kubectl describe pod <pod-name> -n shopkart

# Port-forward backend directly (bypass ingress)
kubectl port-forward svc/backend-service 3000:3000 -n shopkart

# Check MySQL is up
kubectl exec -it statefulset/mysql -n shopkart -- mysql -u shopkart -pshopkart123 shopkart -e "SELECT * FROM products;"
```

## Helm Commands

```bash
# Upgrade after code change
helm upgrade shopkart ./helm/shopkart

# Upgrade with dev values
helm upgrade shopkart ./helm/shopkart -f ./helm/shopkart/values-dev.yaml

# View release history
helm history shopkart

# Rollback to previous release
helm rollback shopkart 1

# Dry-run (preview what will be applied)
helm install shopkart ./helm/shopkart --dry-run --debug

# Render templates locally without deploying
helm template shopkart ./helm/shopkart

# Uninstall
helm uninstall shopkart
```

---

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Liveness check |
| `GET` | `/ready` | Readiness check (pings MySQL) |
| `GET` | `/api/products` | List all products (Redis cached) |
| `GET` | `/api/products/:id` | Get single product |
| `GET` | `/api/cart/:sessionId` | Get cart contents |
| `POST` | `/api/cart/:sessionId` | Add item to cart |
| `DELETE` | `/api/cart/:sessionId/:productId` | Remove item from cart |
| `POST` | `/api/orders` | Place order |
| `GET` | `/api/orders/:id` | Get order details |

---

## Project Structure

```
shopkart/
├── backend/
│   ├── server.js          # Express API — products, cart, orders
│   ├── package.json
│   └── Dockerfile
├── frontend/
│   ├── index.html         # Single-page storefront (vanilla JS)
│   ├── nginx.conf
│   └── Dockerfile
├── mysql-init/
│   └── init.sql           # DB schema + seed data
├── k8s/
│   └── manifests/         # Raw Kubernetes YAML files
│       ├── 00-namespace.yaml
│       ├── 01-config.yaml
│       ├── 02-mysql.yaml
│       ├── 03-redis.yaml
│       ├── 04-backend.yaml
│       ├── 05-frontend.yaml
│       └── 06-ingress.yaml
├── helm/
│   └── shopkart/
│       ├── Chart.yaml
│       ├── values.yaml        # Production defaults
│       ├── values-dev.yaml    # Dev overrides
│       └── templates/
│           ├── namespace.yaml
│           ├── configmap.yaml
│           ├── mysql-init-configmap.yaml
│           ├── mysql.yaml
│           ├── redis.yaml
│           ├── backend.yaml
│           ├── frontend.yaml
│           └── ingress.yaml
└── docker-compose.yml     # Local dev without K8s
```

---

## What I Learned / Built

- Containerized a multi-service Node.js application with Docker
- Deployed stateful (MySQL) and stateless (API, frontend) workloads separately using the right K8s controllers
- Used PersistentVolumeClaim to ensure data persistence across pod restarts
- Configured liveness and readiness probes for zero-downtime deployments
- Set up HorizontalPodAutoscaler to scale the API automatically under load
- Managed configuration with ConfigMaps and sensitive data with Secrets
- Routed traffic via nginx Ingress controller with path-based routing
- Packaged everything as a Helm chart with environment-specific values files
- Used Redis for cart caching to reduce database load
