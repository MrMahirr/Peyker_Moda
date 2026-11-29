#!/usr/bin/env bash
# ==============================================================================
# Peyker Moda — Production & Staging Deploy Scripti
# ==============================================================================
# Kullanım:
#   scripts/deploy.sh <production|staging> <git-sha>
#
# Ortam değişkenleri (isteğe bağlı):
#   DEPLOY_HEALTH_TIMEOUT  Sağlık kontrolü zaman aşımı saniyesi (varsayılan: 180)
#   DEPLOY_LOCK_DIR        Kilit dosyası dizini (varsayılan: $HOME/.cache/peyker-deploy)
#
# Not: Bu script kendi bulunduğu dizine bağımlı değildir; çalışma dizini seçilen
# ortama göre sabit olarak belirlenir (CI/CD tarafından geçici dizinden
# çalıştırılabilir).
# ==============================================================================

set -Eeuo pipefail

# Global durum değişkenleri
DEPLOY_ENV=""
TARGET_SHA=""
DEPLOY_DIR=""
DEPLOY_BRANCH=""
ENV_FILE=""
PREVIOUS_SHA=""
RESOLVED_SHA=""
HEALTH_TIMEOUT="${DEPLOY_HEALTH_TIMEOUT:-180}"
readonly HEALTH_POLL_INTERVAL=3
readonly SHARED_NETWORK="peyker_shared"

COMPOSE_ARGS=()
ALL_SERVICES=()
BUILD_SERVICES=()
FAILED_SERVICES=()

# ==============================================================================
# Loglama Yardımcıları
# ==============================================================================

log() {
  local timestamp
  timestamp="$(date '+%Y-%m-%d %H:%M:%S')"
  printf '[%s] [BİLGİ] %s\n' "${timestamp}" "$*"
}

log_warn() {
  local timestamp
  timestamp="$(date '+%Y-%m-%d %H:%M:%S')"
  printf '[%s] [UYARI] %s\n' "${timestamp}" "$*" >&2
}

log_error() {
  local timestamp
  timestamp="$(date '+%Y-%m-%d %H:%M:%S')"
  printf '[%s] [HATA] %s\n' "${timestamp}" "$*" >&2
}

usage() {
  printf 'Kullanım: %s <production|staging> <git-sha>\n' "$0" >&2
}

# ==============================================================================
# Doğrulama ve Ortam Konfigürasyonu
# ==============================================================================

validate_args() {
  if [[ $# -ne 2 ]]; then
    log_error "Eksik veya fazla argüman verildi."
    usage
    exit 1
  fi

  DEPLOY_ENV="$1"
  TARGET_SHA="$2"

  case "${DEPLOY_ENV}" in
    production|staging)
      ;;
    *)
      log_error "Geçersiz ortam: '${DEPLOY_ENV}'. Yalnızca 'production' veya 'staging' kabul edilir."
      usage
      exit 1
      ;;
  esac

  if [[ ! "${TARGET_SHA}" =~ ^[0-9a-f]{7,40}$ ]]; then
    log_error "Geçersiz git SHA biçimi: '${TARGET_SHA}' (7-40 karakter küçük harfli hex bekleniyor)."
    exit 1
  fi

  if [[ ! "${HEALTH_TIMEOUT}" =~ ^[1-9][0-9]*$ ]]; then
    log_error "Geçersiz DEPLOY_HEALTH_TIMEOUT değeri: '${HEALTH_TIMEOUT}' (pozitif tam sayı olmalı)."
    exit 1
  fi
}

configure_environment() {
  case "${DEPLOY_ENV}" in
    production)
      DEPLOY_DIR="/var/www/peyker-app"
      DEPLOY_BRANCH="master"
      ENV_FILE=".env.docker"
      # Production için -p verilmez; mevcut dizin adına dayalı proje adı korunur.
      COMPOSE_ARGS=(-f docker-compose.prod.yml --env-file .env.docker)
      ALL_SERVICES=(postgres redis rustfs api admin storefront nginx)
      BUILD_SERVICES=(api admin storefront nginx)
      ;;
    staging)
      DEPLOY_DIR="/var/www/peyker-app-staging"
      DEPLOY_BRANCH="dev"
      ENV_FILE=".env.staging"
      COMPOSE_ARGS=(-p peyker_staging -f docker-compose.prod.yml -f docker-compose.staging.yml --env-file .env.staging)
      # Staging'de nginx asla başlatılmaz; prod nginx peyker_shared üzerinden proxy yapar.
      ALL_SERVICES=(postgres redis rustfs api admin storefront)
      BUILD_SERVICES=(api admin storefront)
      ;;
  esac
}

validate_prerequisites() {
  if [[ ! -d "${DEPLOY_DIR}" ]]; then
    log_error "Hedef deploy dizini bulunamadı: ${DEPLOY_DIR}"
    exit 1
  fi

  if [[ ! -d "${DEPLOY_DIR}/.git" ]]; then
    log_error "Hedef dizin geçerli bir git deposu değil: ${DEPLOY_DIR}"
    exit 1
  fi

  if [[ ! -f "${DEPLOY_DIR}/${ENV_FILE}" ]]; then
    log_error "Ortam dosyası bulunamadı: ${DEPLOY_DIR}/${ENV_FILE}"
    exit 1
  fi

  if ! docker network inspect "${SHARED_NETWORK}" >/dev/null 2>&1; then
    log_warn "Paylaşımlı Docker ağı (${SHARED_NETWORK}) bulunamadı; oluşturuluyor..."
    docker network create "${SHARED_NETWORK}" >/dev/null
    log "Docker ağı oluşturuldu: ${SHARED_NETWORK}"
  fi
}

# ==============================================================================
# Kilit (Lock) Yönetimi
# ==============================================================================

acquire_lock() {
  local lock_dir="${DEPLOY_LOCK_DIR:-$HOME/.cache/peyker-deploy}"
  local lock_file="${lock_dir}/peyker-deploy-${DEPLOY_ENV}.lock"

  mkdir -p "${lock_dir}"

  # Eşzamanlı deploy'ların çakışmasını ve eski bir commit'in yenisinin üzerine
  # yazılmasını önlemek için bloklamayan (non-blocking) kilit alınır.
  exec 9>"${lock_file}"
  if ! flock -n 9; then
    log_error "${DEPLOY_ENV} ortamı için başka bir deploy işlemi zaten devam ediyor (kilit: ${lock_file})."
    exit 1
  fi
  log "Deploy kilidi alındı: ${lock_file}"
}

# ==============================================================================
# Docker Compose ve Git İşlemleri
# ==============================================================================

run_compose() {
  docker compose "${COMPOSE_ARGS[@]}" "$@"
}

fetch_and_checkout() {
  PREVIOUS_SHA="$(git rev-parse HEAD)"
  log "Mevcut HEAD commit: ${PREVIOUS_SHA}"

  log "Uzak depo güncelleniyor: origin/${DEPLOY_BRANCH}"
  git fetch --prune origin "${DEPLOY_BRANCH}"

  if ! RESOLVED_SHA="$(git rev-parse --verify "${TARGET_SHA}^{commit}" 2>/dev/null)"; then
    log_error "Hedef commit nesnesi bulunamadı: ${TARGET_SHA}"
    exit 1
  fi

  if ! git merge-base --is-ancestor "${RESOLVED_SHA}" "origin/${DEPLOY_BRANCH}"; then
    log_error "Hedef commit (${RESOLVED_SHA}), origin/${DEPLOY_BRANCH} geçmişinde yer almıyor; deploy reddedildi."
    exit 1
  fi

  log "Hedef commit'e geçiliyor: ${RESOLVED_SHA}"
  # Takip edilmeyen .env.* ve .deploy-history dosyalarını korumak için git clean kullanılmaz.
  git reset --hard "${RESOLVED_SHA}"
}

build_services() {
  log "Docker image'ları build ediliyor: ${BUILD_SERVICES[*]}"
  run_compose build "${BUILD_SERVICES[@]}"
}

start_services() {
  log "Servisler güncelleniyor (up -d --remove-orphans): ${ALL_SERVICES[*]}"
  run_compose up -d --remove-orphans "${ALL_SERVICES[@]}"
}

# ==============================================================================
# Sağlık Kontrolü ve Smoke Test
# ==============================================================================

is_service_ready() {
  local service="$1"
  local cid
  local has_health
  local health_status
  local is_running

  cid="$(run_compose ps -q "${service}" 2>/dev/null || true)"
  if [[ -z "${cid}" ]]; then
    return 1
  fi

  has_health="$(docker inspect --format '{{if .State.Health}}yes{{else}}no{{end}}' "${cid}" 2>/dev/null || printf 'error')"
  if [[ "${has_health}" == "yes" ]]; then
    health_status="$(docker inspect --format '{{.State.Health.Status}}' "${cid}" 2>/dev/null || printf 'unknown')"
    if [[ "${health_status}" == "healthy" ]]; then
      return 0
    fi
    return 1
  elif [[ "${has_health}" == "no" ]]; then
    is_running="$(docker inspect --format '{{.State.Running}}' "${cid}" 2>/dev/null || printf 'false')"
    if [[ "${is_running}" == "true" ]]; then
      return 0
    fi
    return 1
  fi

  return 1
}

wait_for_health() {
  local deadline
  local now
  local service
  local pending=()

  deadline=$(( $(date +%s) + HEALTH_TIMEOUT ))
  log "Servis sağlık kontrolleri bekleniyor (zaman aşımı: ${HEALTH_TIMEOUT}s)..."

  while true; do
    pending=()
    for service in "${ALL_SERVICES[@]}"; do
      if ! is_service_ready "${service}"; then
        pending+=("${service}")
      fi
    done

    if (( ${#pending[@]} == 0 )); then
      FAILED_SERVICES=()
      log "Tüm servisler sağlıklı ve çalışır durumda."
      return 0
    fi

    now="$(date +%s)"
    if (( now >= deadline )); then
      FAILED_SERVICES=("${pending[@]}")
      log_error "Sağlık kontrolü zaman aşımına uğradı (${HEALTH_TIMEOUT}s). Hazır olmayan servisler: ${FAILED_SERVICES[*]}"
      return 1
    fi

    log "Beklenen servisler: ${pending[*]} (kalan süre: $(( deadline - now ))s)"
    sleep "${HEALTH_POLL_INTERVAL}"
  done
}

verify_production_smoke() {
  if [[ "${DEPLOY_ENV}" != "production" ]]; then
    return 0
  fi

  local nginx_cid
  local nginx_running

  log "Production smoke testi çalıştırılıyor..."

  nginx_cid="$(run_compose ps -q nginx 2>/dev/null || true)"
  if [[ -z "${nginx_cid}" ]]; then
    log_error "Production smoke testi başarısız: nginx container'ı bulunamadı."
    FAILED_SERVICES=(nginx)
    return 1
  fi

  nginx_running="$(docker inspect --format '{{.State.Running}}' "${nginx_cid}" 2>/dev/null || printf 'false')"
  if [[ "${nginx_running}" != "true" ]]; then
    log_error "Production smoke testi başarısız: nginx container'ı çalışmıyor."
    FAILED_SERVICES=(nginx)
    return 1
  fi

  if ! run_compose exec -T nginx wget --no-verbose --tries=1 --spider http://127.0.0.1:80/nginx-health >/dev/null 2>&1; then
    log_error "Production smoke testi başarısız: nginx /nginx-health yanıt vermiyor."
    FAILED_SERVICES=(nginx)
    return 1
  fi

  if ! run_compose exec -T api node -e "fetch('http://localhost:3000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))" >/dev/null 2>&1; then
    log_error "Production smoke testi başarısız: API /api/health yanıt vermiyor."
    FAILED_SERVICES=(api)
    return 1
  fi

  log "Production smoke testi başarılı (nginx ve API yanıt veriyor)."
  return 0
}

# ==============================================================================
# Hata Logları, Rollback, Temizlik ve Geçmiş Kaydı
# ==============================================================================

print_failure_logs() {
  local target_services=()

  if (( ${#FAILED_SERVICES[@]} > 0 )); then
    target_services=("${FAILED_SERVICES[@]}")
  else
    target_services=("${ALL_SERVICES[@]}")
  fi

  log_error "Sorunlu servislerin son 100 satır logu yazdırılıyor: ${target_services[*]}"
  run_compose logs --tail=100 "${target_services[@]}" || true
}

rollback() {
  log_warn "DİKKAT: Veritabanı migration'ları (prisma migrate deploy) otomatik olarak geri alınmaz; şema değişikliği varsa manuel kontrol gereklidir."

  if [[ "${PREVIOUS_SHA}" == "${RESOLVED_SHA}" ]]; then
    log_warn "Önceki commit (${PREVIOUS_SHA}) hedef commit ile aynı; rollback atlanıyor."
    return 0
  fi

  log_warn "Rollback başlatılıyor: ${RESOLVED_SHA:0:8} -> ${PREVIOUS_SHA:0:8}"

  if ! git reset --hard "${PREVIOUS_SHA}"; then
    log_error "Rollback sırasında git reset başarısız oldu."
    return 1
  fi

  if ! build_services; then
    log_error "Rollback sırasında Docker build başarısız oldu."
    return 1
  fi

  if ! start_services; then
    log_error "Rollback sırasında servisler başlatılamadı."
    return 1
  fi

  if ! wait_for_health || ! verify_production_smoke; then
    log_error "Rollback sonrası servisler sağlıklı duruma gelemedi!"
    print_failure_logs
    return 1
  fi

  log "Rollback tamamlandı; önceki sürüm (${PREVIOUS_SHA:0:8}) sağlıklı çalışıyor."
  return 0
}

cleanup_images() {
  log "Kullanılmayan (dangling) Docker image'ları temizleniyor..."
  # Yalnızca dangling image'lar silinir; asla -a veya volume temizliği yapılmaz.
  docker image prune -f >/dev/null
}

record_deploy_history() {
  local status="$1"
  local timestamp
  local sha_to_record="${RESOLVED_SHA:-${TARGET_SHA}}"

  timestamp="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
  printf '%s %s %s %s\n' "${timestamp}" "${DEPLOY_ENV}" "${sha_to_record}" "${status}" >> "${DEPLOY_DIR}/.deploy-history"
}

# ==============================================================================
# Ana Akış
# ==============================================================================

main() {
  local start_time
  local duration

  start_time="$(date +%s)"

  validate_args "$@"
  configure_environment
  acquire_lock
  validate_prerequisites

  cd "${DEPLOY_DIR}" || exit 1
  log "Deploy başlatılıyor — ortam: ${DEPLOY_ENV}, dizin: ${DEPLOY_DIR}, hedef: ${TARGET_SHA}"

  fetch_and_checkout

  # Build aşaması çalışan container'lara dokunmadan önce yapılır (sıfır kesinti).
  if ! build_services; then
    log_error "Docker build başarısız oldu; çalışan container'lara dokunulmadı."
    if [[ "${PREVIOUS_SHA}" != "${RESOLVED_SHA}" ]]; then
      log_warn "Çalışma dizini önceki commit'e (${PREVIOUS_SHA:0:8}) geri alınıyor..."
      git reset --hard "${PREVIOUS_SHA}" || true
    fi
    record_deploy_history "failed"
    exit 1
  fi

  if ! start_services || ! wait_for_health || ! verify_production_smoke; then
    log_error "Deploy doğrulaması başarısız oldu!"
    print_failure_logs
    if rollback; then
      if [[ "${PREVIOUS_SHA}" == "${RESOLVED_SHA}" ]]; then
        record_deploy_history "failed"
      else
        record_deploy_history "rolled_back"
      fi
    else
      record_deploy_history "rollback_failed"
    fi
    exit 1
  fi

  cleanup_images
  record_deploy_history "success"

  duration=$(( $(date +%s) - start_time ))
  log "Deploy başarıyla tamamlandı! Ortam: ${DEPLOY_ENV} | ${PREVIOUS_SHA:0:8} -> ${RESOLVED_SHA:0:8} | Süre: ${duration}s"
}

main "$@"; exit $?
