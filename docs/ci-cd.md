# Peyker Moda — CI/CD Mimarisi ve Operasyon Kılavuzu

Bu doküman, Peyker Moda monoreposunun GitHub Actions tabanlı CI/CD tasarımını, self-hosted runner kurulumunu, production onay akışını, manuel deploy ve rollback davranışını özetler.

---

## Mimari Diyagram

```mermaid
flowchart TD
    PR["Pull Request (dev / master)"] --> CI["CI Workflow (.github/workflows/ci.yml)\nGitHub-hosted ubuntu-latest\nlint + check-types + build + docker compose build"]

    PushDev["push: dev\nveya manuel dispatch (staging)"] --> CD["CD Workflow (.github/workflows/cd.yml)"]
    PushMaster["push: master\nveya manuel dispatch (production)"] --> CD

    CD --> ReuseCI["Reusable CI (ubuntu-latest)"]
    ReuseCI --> StagingJob["deploy-staging\nRunner: peyker-server\nEnvironment: staging"]
    ReuseCI --> ProdGate{"GitHub Environment Onayı\n(production)"}
    ProdGate -->|Onaylandı| ProdJob["deploy-production\nRunner: peyker-server\nEnvironment: production"]

    StagingJob --> StagingDeploy["scripts/deploy.sh staging <sha>\n/var/www/peyker-app-staging (.env.staging)\npostgres redis rustfs api admin storefront"]
    ProdJob --> ProdDeploy["scripts/deploy.sh production <sha>\n/var/www/peyker-app (.env.docker)\npostgres redis rustfs api admin storefront nginx"]

    ProdDeploy --> SharedNet["peyker_shared ağı\n(Prod Nginx -> Staging servisleri)"]
    StagingDeploy --> SharedNet
```

- **Registry yok:** Docker image'ları doğrudan sunucu üzerinde `docker compose build` ile derlenir; build adımı çalışan container'lara dokunmadan önce çalıştığı için başarısız build'de kesinti olmaz.
- **Güvenlik:** Self-hosted runner (`peyker-server`) yalnızca `push` ve doğrulanmış `workflow_dispatch` olaylarında çalışır; public repo güvenliği gereği `pull_request` olaylarında asla tetiklenmez.
- **İzolasyon:** Staging ortamı asla kendi `nginx` servisini çalıştırmaz; production `nginx`'i `peyker_shared` external ağı üzerinden staging container'larına proxy yapar.

---

## Branch Bazlı Akış

| Tetikleyici | Çalışan Workflow | Hedef Ortam | URL |
| --- | --- | --- | --- |
| `pull_request` → `dev`, `master` | `CI` (`ci.yml`) | Yok (yalnızca doğrulama) | — |
| `push` → `dev` | `CD` (`cd.yml` → `ci.yml`) | `staging` (otomatik) | https://staging.peykermoda.com |
| `push` → `master` | `CD` (`cd.yml` → `ci.yml`) | `production` (onay sonrası) | https://peykermoda.com |

- `ci.yml` yalnızca `pull_request` ve `workflow_call` ile tetiklenir; `dev` veya `master`'a push edildiğinde CI iki kez çalışmaz, yalnızca `cd.yml` içinden bir kez çağrılır.
- Aynı ortama üst üste gelen deploy'lar GitHub Actions `concurrency` (`cancel-in-progress: false`) ve sunucudaki `flock` kilidi (`${DEPLOY_LOCK_DIR:-$HOME/.cache/peyker-deploy}/peyker-deploy-<env>.lock`) ile sıralı yürütülür.

---

## Production Onay Süreci

Production deploy'unun otomatik başlamaması için GitHub tarafında Environment kuralı tanımlanır (YAML içinde değil, GitHub arayüzünde):

1. Repo → **Settings** → **Environments** → `production` ortamını açın (yoksa oluşturun).
2. **Required reviewers** seçeneğini işaretleyip onay verecek kişileri ekleyin.
3. İsteğe bağlı olarak **Deployment branches and tags** kuralını yalnızca `master` branch'i ile sınırlandırın.

**Onaylama:** `master`'a push yapıldığında önce `CI` çalışır, ardından `deploy-production` job'ı **Waiting** durumuna geçer. **Actions** sekmesinde ilgili koşuyu açıp **Review deployments** → `production` → **Approve and deploy** adımıyla canlıya alabilirsiniz.

---

## Manuel Redeploy

### GitHub Actions üzerinden (`workflow_dispatch`)

1. **Actions** → **CD** → **Run workflow** menüsünü açın.
2. **Use workflow from** alanından ilgili branch'i ve **environment** seçeneğinden eşleşen ortamı seçin:
   - `staging` ortamı yalnızca `dev` branch'i ile,
   - `production` ortamı yalnızca `master` branch'i ile çalışır.
3. Eşleşmeyen bir kombinasyon (ör. `dev` branch'inden `production` seçmek) deploy job'larının koşullarından geçmez ve deploy başlatılmaz.

### Sunucudan doğrudan çalıştırma

Acil durumlarda `deploy` kullanıcısı ile hedef commit'teki script kopyası doğrudan çalıştırılabilir (`git reset --hard` sırasında çalışan dosyanın üzerine yazılmasını önlemek için):

```bash
# Staging'e belirli bir commit'i deploy et
git -C /var/www/peyker-app-staging fetch --prune origin dev && \
  bash <(git -C /var/www/peyker-app-staging show <git-sha>:scripts/deploy.sh) staging <git-sha>

# Production'a belirli bir commit'i deploy et (sağlık kontrolü zaman aşımını özelleştirerek)
git -C /var/www/peyker-app fetch --prune origin master && \
  DEPLOY_HEALTH_TIMEOUT=240 bash <(git -C /var/www/peyker-app show <git-sha>:scripts/deploy.sh) production <git-sha>
```

---

## Rollback Davranışı

`scripts/deploy.sh` iki farklı hata noktasını ayrı yönetir:

1. **`docker compose build` aşamasında hata (`up` öncesi):**
   - Çalışan container'lara hiç dokunulmaz (**sıfır kesinti**).
   - Git çalışma dizini önceki commit'e (`git reset --hard <eski-sha>`) döndürülür, `.deploy-history` dosyasına `failed` kaydı eklenir ve script hata koduyla çıkar.
2. **`up -d` veya sağlık kontrolü / smoke test aşamasında hata (`up` sonrası):**
   - Hazır olmayan servislerin son 100 satır logu (`docker compose logs --tail=100`) ekrana basılır.
   - Önceki commit hedef commit'ten farklıysa otomatik **rollback** başlatılır: `git reset --hard <eski-sha>` → yeniden build → `up -d --remove-orphans` → sağlık kontrolü.
   - Rollback başarılı olsa bile deploy başarısız sayıldığı için script sıfırdan farklı çıkış koduyla sonlanır; `.deploy-history` dosyasına `rolled_back` (rollback de başarısızsa `rollback_failed`) yazılır.

> **Önemli Uyarı — Veritabanı Migration'ları:** API container'ı başlarken `prisma migrate deploy` çalıştırır. Otomatik rollback kod ve container'ları önceki sürüme döndürür ancak **uygulanmış Prisma migration'larını geri almaz**. Geriye dönük uyumsuz (destructive) bir şema değişikliği sonrası rollback olduysa veritabanı durumunu manuel doğrulayın veya yedekten dönün.

Deploy geçmişi her ortamın dizininde `<dir>/.deploy-history` dosyasında (`<UTC-zaman> <ortam> <sha> <durum>`) tutulur ve `.gitignore` ile takip dışı bırakılır.

---

## Self-Hosted Runner Kurulum ve Bakım

Runner sunucuda `deploy` kullanıcısı (docker grubunda) ile çalışır.

### İlk kurulum

GitHub Repo → **Settings** → **Actions** → **Runners** → **New self-hosted runner** (Linux x64) sayfasından indirme adımlarını izledikten sonra (ör. `/home/deploy/actions-runner` içinde):

```bash
./config.sh \
  --url https://github.com/MrMahirr/Peyker_Moda \
  --token <REG_TOKEN> \
  --labels peyker-server \
  --name peyker-server \
  --unattended

sudo ./svc.sh install deploy && sudo ./svc.sh start
```

### Bakım komutları

```bash
# Servis durumunu ve loglarını kontrol et
cd ~/actions-runner
sudo ./svc.sh status
sudo journalctl -u 'actions.runner.*' -f

# Runner servisini yeniden başlat / durdur
sudo ./svc.sh restart
sudo ./svc.sh stop

# Runner'ı sistemden kaldırmak gerekirse
sudo ./svc.sh stop
sudo ./svc.sh uninstall
./config.sh remove --token <REMOVE_TOKEN>
```

---

## Sorun Giderme

- **"başka bir deploy işlemi zaten devam ediyor" (kilit hatası):** Aynı ortam için başka bir `deploy.sh` süreci çalışıyordur. Aktif süreci `ps aux | grep deploy.sh` ile kontrol edin; süreç bitince `${DEPLOY_LOCK_DIR:-$HOME/.cache/peyker-deploy}/peyker-deploy-<env>.lock` üzerindeki `flock` kilidi otomatik serbest kalır.
- **Sağlık kontrolü zaman aşımı (`180s`):** Yavaş başlangıç veya uzun süren migration durumunda geçici olarak `DEPLOY_HEALTH_TIMEOUT=300` ile tekrar deneyin; sürekli tekrarlıyorsa `docker compose ... logs --tail=100 <servis>` çıktısında `api` Prisma migration veya `storefront` başlangıç hatalarını inceleyin.
- **`peyker_shared` ağı bulunamadı:** `deploy.sh` eksikse otomatik oluşturur; manuel oluşturmak için `docker network create peyker_shared`.
- **Ortam dosyası eksik (`.env.docker` / `.env.staging`):** Deploy scripti güvenlik için eksik `.env.*` dosyası ile devam etmez ve `git clean` çalıştırmaz. İlgili dosyanın hedef dizinde `deploy` kullanıcısı tarafından okunabilir olduğunu doğrulayın.
- **Git fetch / deploy key hatası:** `deploy` kullanıcısının SSH yapılandırmasını (`~/.ssh/config`) kontrol edin ve `ssh -T git@github.com` ile erişimi doğrulayın.
- **Disk doluluğu:** Her başarılı deploy sonunda `docker image prune -f` (yalnızca dangling image'lar) çalışır. Build cache büyürse sunucuda kontrollü olarak `docker builder prune` çalıştırılabilir (volume'lara asla dokunulmaz).
