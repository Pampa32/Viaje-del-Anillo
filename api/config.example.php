<?php
// api/config.php

$host = isset($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : '';

$isLocal =
  (strpos($host, 'localhost') !== false) ||
  (strpos($host, '127.0.0.1') !== false);

if ($isLocal) {
  return [
    'host' => '',
    'db'   => '', 
    'user' => '',
    'pass' => '',
    'charset' => '',
  ];
}

// HOSTINGER
return [
  'host' => 'localhost',
  'db'   => '',
  'user' => '',
  'pass' => '',
  'charset' => '',
];
