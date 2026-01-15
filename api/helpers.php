<?php
// api/helpers.php

function json_in(): array {
  $raw = file_get_contents('php://input');
  if (!$raw) return [];
  $data = json_decode($raw, true);
  return is_array($data) ? $data : [];
}

function json_out($data, int $code = 200): void {
  http_response_code($code);
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode($data, JSON_UNESCAPED_UNICODE);
  exit;
}

function require_session(): void {
  if (session_status() !== PHP_SESSION_ACTIVE) session_start();
  if (empty($_SESSION['user_id']) || empty($_SESSION['run_id'])) {
    json_out(['error' => 'No autenticado'], 401);
  }
}

function now_sql(): string {
  return date('Y-m-d H:i:s');
}

function read_hitos_json(): array {

  $p1 = realpath(__DIR__ . '/../data/hitos.json');
  $p2 = realpath(__DIR__ . '/data/hitos.json');
  $path = $p1 ?: $p2;
  if (!$path || !file_exists($path)) return [];
  $raw = file_get_contents($path);
  $data = json_decode($raw, true);
  return is_array($data) ? $data : [];
}
