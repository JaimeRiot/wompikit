<?php

declare(strict_types=1);

namespace WompiKit\Tests\Support;

use RuntimeException;

/**
 * Boots PHP's built-in web server with `stub-router.php` on a free local port.
 * The test suite never talks to the real Wompi API.
 */
final class StubServer
{
    /** @var resource|null */
    private $process = null;
    private int $port;
    private string $logFile;

    public function __construct()
    {
        $this->port = self::freePort();
        $this->logFile = (string) tempnam(sys_get_temp_dir(), "wompikit-stub-");
    }

    public function start(): void
    {
        if ($this->process !== null) {
            return;
        }

        $command = [
            PHP_BINARY,
            "-d",
            "display_errors=1",
            "-S",
            "127.0.0.1:{$this->port}",
            __DIR__ . "/stub-router.php",
        ];

        $descriptors = [
            0 => ["pipe", "r"],
            1 => ["file", $this->logFile . ".server.log", "a"],
            2 => ["file", $this->logFile . ".server.log", "a"],
        ];

        $process = proc_open($command, $descriptors, $pipes, null, [
            "STUB_LOG" => $this->logFile,
            "PATH" => (string) getenv("PATH"),
        ]);

        if (!is_resource($process)) {
            throw new RuntimeException("Unable to start the PHP built-in server for the test stub.");
        }

        if (isset($pipes[0]) && is_resource($pipes[0])) {
            fclose($pipes[0]);
        }

        $this->process = $process;
        $this->waitUntilReady();
    }

    public function baseUrl(): string
    {
        return "http://127.0.0.1:{$this->port}";
    }

    /**
     * Requests observed by the stub since the last {@see clearRequests()} call.
     *
     * @return list<array<string, mixed>>
     */
    public function requests(): array
    {
        if (!is_file($this->logFile)) {
            return [];
        }

        $requests = [];
        foreach (file($this->logFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
            $decoded = json_decode($line, true);
            if (is_array($decoded)) {
                $requests[] = $decoded;
            }
        }

        return $requests;
    }

    public function clearRequests(): void
    {
        file_put_contents($this->logFile, "");
    }

    /**
     * Returns a request observed by the stub, or fails the calling test.
     *
     * @return array<string, mixed>
     */
    public function lastRequest(string $method, string $uri): array
    {
        $matches = array_values(array_filter(
            $this->requests(),
            static fn (array $request): bool => $request["method"] === $method && $request["uri"] === $uri
        ));

        if ($matches === []) {
            throw new RuntimeException("The stub never received {$method} {$uri}.");
        }

        return $matches[count($matches) - 1];
    }

    public function stop(): void
    {
        if ($this->process === null) {
            return;
        }

        proc_terminate($this->process);
        proc_close($this->process);
        $this->process = null;

        @unlink($this->logFile);
        @unlink($this->logFile . ".server.log");
    }

    /**
     * Reserves a free TCP port on the loopback interface.
     */
    public static function freePort(): int
    {
        $socket = stream_socket_server("tcp://127.0.0.1:0", $errno, $errstr);
        if ($socket === false) {
            throw new RuntimeException("Unable to find a free TCP port: {$errstr}");
        }

        $name = (string) stream_socket_get_name($socket, false);
        fclose($socket);

        return (int) substr($name, (int) strrpos($name, ":") + 1);
    }

    private function waitUntilReady(): void
    {
        $deadline = microtime(true) + 5.0;
        do {
            $socket = @fsockopen("127.0.0.1", $this->port, $errno, $errstr, 0.1);
            if (is_resource($socket)) {
                fclose($socket);
                return;
            }
            usleep(50_000);
        } while (microtime(true) < $deadline);

        $this->stop();
        throw new RuntimeException("The PHP built-in server stub did not start on port {$this->port}.");
    }
}
