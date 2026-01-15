<?php
// steps_last.php
require 'conexion.php';

$user = $_GET['user'] ?? '';
$today = date('Y-m-d');

$stmt = $db->prepare("SELECT steps_synced FROM steps_sync_log WHERE user_id=? AND day=? LIMIT 1");
$stmt->execute([$user, $today]);
$row = $stmt->fetch(PDO::FETCH_ASSOC);

echo json_encode([
  'steps' => $row ? intval($row['steps_synced']) : 0
]);
