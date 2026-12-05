import { Message, useLocale } from "@/i18n";
import Hint from "@/components/hint";
import { Alert, Button, Input, Label, Link, Spinner } from "@heroui/react";
import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Check, Copy, FolderOpen, Globe, ShieldAlert, ShieldCheck } from "@/components/icons";
import { Segments } from "@/components/selection";
import type { ProjectInfo } from "./App";

interface McInfo {
  jar: string | null;
  port: number;
  lanIp: string | null;
  eulaExists: boolean;
  eulaAccepted: boolean;
  propertiesExists: boolean;
  needsFirstRun: boolean;
}

interface PropEntry {
  key: string;
  value: string;
}

interface ExposeResult {
  publicAddress: string;
  externalPort: number;
  wanIp: string;
  cgnat: boolean;
  permanent: boolean;
}

interface ExposeStatus {
  publicAddress: string;
  externalPort: number;
}

function FallbackBlock({ port }: { port: number }) {
  const { t } = useLocale();
  return (
    <div className="mc-fallback">
      <div className="mc-fallback-title">{t("Use a tunnel to share your server without changing router settings or revealing your home IP.")}</div>
      <p className="dim">
        <Message source="A tunnel like {link} supplies a public address that works behind CGNAT. Set it to port {port}, then share the public address with your friends." values={{
          link: <Link href="https://playit.gg" onClick={(e) => { e.preventDefault(); void openUrl("https://playit.gg"); }}>playit.gg</Link>,
          port,
        }} />
      </p>
    </div>
  );
}

function ExposeSection({
  projectId,
  port,
  lanIp,
  props,
}: {
  projectId: string;
  port: number;
  lanIp: string | null;
  props: PropEntry[] | null;
}) {
  const { t } = useLocale();
  const [state, setState] = useState<"idle" | "opening" | "open" | "cgnat" | "unsupported" | "error">("idle");
  const [result, setResult] = useState<ExposeResult | null>(null);
  const [addr, setAddr] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    invoke<ExposeStatus | null>("mc_expose_status", { id: projectId })
      .then((s) => {
        if (s && s.publicAddress) {
          setAddr(s.publicAddress);
          setState("open");
        }
      })
      .catch(() => {});
  }, [projectId]);

  const open = async () => {
    setState("opening");
    setErr("");
    try {
      const r = await invoke<ExposeResult>("mc_expose_open", { id: projectId });
      setResult(r);
      if (r.cgnat) {
        setState("cgnat");
      } else {
        setAddr(r.publicAddress);
        setState("open");
      }
    } catch (e) {
      const m = String(e);
      setErr(m);
      setState(m.includes("UPnP") ? "unsupported" : "error");
    }
  };

  const close = async () => {
    try {
      await invoke("mc_expose_close", { id: projectId });
    } catch {
      /* best-effort */
    }
    setState("idle");
    setResult(null);
    setAddr("");
  };

  const firewall = () => invoke("mc_add_firewall_rule", { port }).catch(() => {});

  const pv = (k: string) => props?.find((p) => p.key === k)?.value;
  const warnings: string[] = [];
  if (pv("online-mode") === "false")
    warnings.push("online-mode=false, anyone can join as any username (even an op's). Turn it back on before exposing.");
  if (pv("white-list") !== undefined && pv("white-list") !== "true")
    warnings.push("white-list is off, the whole internet can join. Set white-list=true in server.properties.");
  if (pv("enable-rcon") === "true")
    warnings.push("enable-rcon=true, never forward RCON (25575). Only the game port is opened.");

  return (
    <div className="mc-expose">
      <div className="mc-props-head">{t("Expose to internet")}</div>

      {warnings.length > 0 && (
        <ul className="mc-warn-list">
          {warnings.map((w, i) => (
            <li key={i} className="warn-text">{t(w)}</li>
          ))}
        </ul>
      )}

      {state === "idle" && (
        <>
          <p className="dim">
            {t("UPnP opens port {port} on your router so people outside your network can join. Players can see your public IP.", { port })}
          </p>
          <div className="mc-actions">
            <Button variant="primary" onPress={open}>
              <Globe size={15} />
              {t("Expose to internet")}
            </Button>
          </div>
        </>
      )}

      {state === "opening" && (
        <div className="mc-actions">
          <Button variant="primary" isPending>
            <Spinner size="sm" />{t("Opening port {port}…", { port })}</Button>
        </div>
      )}

      {state === "open" && (
        <>
          <p className="ok-text mc-icon-line">
            <ShieldCheck size={15} /> {t("Open. Internet players can join.")}
          </p>
          <ConnectAddress label="Internet" addr={addr} />
          <ConnectAddress label="LAN" addr={`${lanIp ?? "your-lan-ip"}:${port}`} />
          <p className="dim mc-note">
            {t("Testing this public address from your own network may fail even when outside players can connect. Ask a friend to test.")}
          </p>
          {result?.permanent && (
            <p className="dim mc-note">
              {t("This router only supports permanent mappings. FoldDeck removes the mapping when you stop exposing the server or quit.")}
            </p>
          )}
          <div className="mc-actions">
            <Button variant="secondary" onPress={firewall}>
              <ShieldAlert size={15} />
              {t("Allow in Windows Firewall")}
            </Button>
            <Button variant="danger-soft" onPress={close}>
              {t("Stop exposing")}
            </Button>
          </div>
          <p className="dim mc-note">
            {t("Windows must also allow incoming connections. Approve the Java prompt or select Allow in Windows Firewall above.")}
          </p>
        </>
      )}

      {state === "cgnat" && (
        <>
          <p className="warn-text mc-icon-line">
            <ShieldAlert size={15} /> {t("Your router is behind carrier-grade NAT (WAN IP {ip}). Port forwarding cannot make the server reachable.", { ip: result?.wanIp ?? "–" })}
          </p>
          <FallbackBlock port={port} />
          <div className="mc-actions">
            <Button variant="secondary" onPress={() => setState("idle")}>{t("Back")}</Button>
          </div>
        </>
      )}

      {state === "unsupported" && (
        <>
          <p className="warn-text">{t("Automatic port setup unavailable. UPnP is off or unsupported on your router.")}</p>
          <div className="info-table mc-manual">
            <div className="info-row"><span className="info-key">{t("protocol")}</span><span className="info-val">TCP</span></div>
            <div className="info-row"><span className="info-key">{t("port (ext + int)")}</span><span className="info-val">{port}</span></div>
            <div className="info-row"><span className="info-key">{t("internal IP")}</span><span className="info-val">{lanIp ?? "your-lan-ip"}</span></div>
          </div>
          <p className="dim mc-note">{t("Set up port forwarding on your router or use a tunnel.")}</p>
          <FallbackBlock port={port} />
          <div className="mc-actions">
            <Button variant="secondary" onPress={open}>{t("Try UPnP again")}</Button>
          </div>
        </>
      )}

      {state === "error" && (
        <>
          <p className="warn-text">{t(err)}</p>
          <div className="mc-actions">
            <Button variant="secondary" onPress={open}>{t("Try again")}</Button>
          </div>
        </>
      )}
    </div>
  );
}

const MEM_PRESETS = ["1G", "2G", "4G", "6G", "8G"];

function ConnectAddress({ label, addr }: { label: string; addr: string }) {
  const { t } = useLocale();
  const name = t(label);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (copyState === "idle") return;
    const timer = window.setTimeout(() => setCopyState("idle"), 1800);
    return () => window.clearTimeout(timer);
  }, [copyState]);

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(addr);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  const feedback = copyState === "copied" ? t("Copied") : copyState === "failed" ? t("Copy failed") : "";

  return (
    <div className="mc-connection">
      <span className="mc-connection-label">{name}</span>
      <div className="mc-connection-value">
        <code className="mc-address">{addr}</code>
        <Hint text={feedback || t("Copy address")}>
          <Button variant="ghost" size="sm" aria-label={t("Copy {label} address", { label: name })} isIconOnly onPress={copyAddress}>
            {copyState === "copied" ? <Check size={14} /> : copyState === "failed" ? <ShieldAlert size={14} /> : <Copy size={14} />}
          </Button>
        </Hint>
      </div>
      <span role="status" className="sr-only">{feedback}</span>
    </div>
  );
}

export default function MinecraftPanel({
  project,
  onStart,
  onChanged,
}: {
  project: ProjectInfo;
  onStart: () => void;
  onChanged: () => void;
}) {
  const { t } = useLocale();
  const [info, setInfo] = useState<McInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [props, setProps] = useState<PropEntry[] | null>(null);

  const load = useCallback(() => {
    invoke<McInfo>("get_minecraft_info", { id: project.id })
      .then(setInfo)
      .catch((e) => setError(String(e)));
  }, [project.id]);

  useEffect(load, [load]);

  useEffect(() => {
    if (!info?.propertiesExists) return;
    invoke<PropEntry[]>("read_minecraft_properties", { id: project.id })
      .then(setProps)
      .catch(() => setProps(null));
  }, [info?.propertiesExists, project.id]);

  const mem = project.startCommand?.match(/-Xmx(\S+)/)?.[1] ?? "2G";

  const applyMemory = async (m: string) => {
    const jar = info?.jar ?? "server.jar";
    const cur = project.startCommand ?? `java -Xmx2G -jar "${jar}" nogui`;
    let c = /-Xmx\S+/.test(cur) ? cur.replace(/-Xmx\S+/, `-Xmx${m}`) : cur.replace(/\bjava\b/, `java -Xmx${m}`);
    c = /-Xms\S+/.test(c) ? c.replace(/-Xms\S+/, `-Xms${m}`) : c.replace(/-Xmx\S+/, (x) => `${x} -Xms${m}`);
    await invoke("set_start_command", { id: project.id, command: c });
    onChanged();
  };

  const saveProp = (key: string, value: string) =>
    invoke("set_minecraft_property", { id: project.id, key, value }).catch(() => {});

  const acceptEula = async () => {
    setError(null);
    try {
      await invoke("accept_minecraft_eula", { id: project.id });
      load();
      onChanged();
    } catch (e) {
      setError(String(e));
    }
  };

  if (error) return <Alert status="danger"><Alert.Content><Alert.Description>{t(error)}</Alert.Description></Alert.Content></Alert>;
  if (!info) return <div className="info-table loading-state" role="status"><Spinner size="sm" /> {t("Loading…")}</div>;

  return (
    <div className="info-table mc-panel">
      <section className="mc-connections" aria-labelledby="mc-connections-heading">
        <h2 id="mc-connections-heading" className="mc-props-head">{t("Connections")}</h2>
        <ConnectAddress label="This PC" addr={`localhost:${info.port}`} />
        {info.lanIp && <ConnectAddress label="LAN" addr={`${info.lanIp}:${info.port}`} />}
      </section>

      <dl>
        <div className="info-row">
          <dt className="info-key">{t("Server JAR")}</dt>
          <dd className="info-val">{info.jar ?? t("No server JAR found")}</dd>
        </div>
        <div className="info-row">
          <dt className="info-key">{t("Port")}</dt>
          <dd className="info-val"><code>{info.port}</code></dd>
        </div>
        {info.jar && (
          <div className="info-row">
            <dt className="info-key">{t("Memory (RAM)")}</dt>
            <dd className="info-val mc-mem">
              <Segments label={t("Memory presets")} value={mem} options={MEM_PRESETS.map((preset) => [preset, preset])} onChange={applyMemory} />
              <Input
                className="mc-mem-input"
                aria-label={t("Custom memory")}
                defaultValue={mem}
                key={mem}
                spellCheck={false}
                title={t("Custom (e.g. 3G, 512M)")}
                onBlur={(event) => {
                  const value = event.currentTarget.value.trim();
                  if (value && value !== mem) void applyMemory(value);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
              />
            </dd>
          </div>
        )}
        <div className="info-row">
          <dt className="info-key">EULA</dt>
          <dd className="info-val">
            {info.eulaAccepted ? (
              <span className="ok-text mc-icon-line">
                <Check size={14} /> {info.jar && !info.needsFirstRun ? t("Accepted · Ready to start") : t("Accepted")}
              </span>
            ) : (
              <span className="warn-text">{info.eulaExists ? t("Not accepted") : t("Not generated yet")}</span>
            )}
          </dd>
        </div>
      </dl>

      {(!info.jar || info.needsFirstRun || !info.eulaAccepted) && (
        <div className="mc-setup">
          {info.jar == null ? (
            <p className="dim">
              {t("Drop a server jar (paper.jar, server.jar, …) into the project folder, then reopen this tab.")}
            </p>
          ) : info.needsFirstRun ? (
            <>
              <p>
                <Message source="The first run creates {properties} and {eula}. Start the server once, accept the EULA, then start it again." values={{
                  properties: <code className="inline-code">server.properties</code>,
                  eula: <code className="inline-code">eula.txt</code>,
                }} />
              </p>
              <div className="mc-actions">
                <Button variant="primary" onPress={onStart}>
                  {t("Run setup (first start)")}
                </Button>
              </div>
            </>
          ) : (
            <>
              <p>
                <Message source="Running the server requires accepting the {link}. When you accept, FoldDeck writes {value}." values={{
                  link: <Link href="https://aka.ms/MinecraftEULA" onClick={(e) => { e.preventDefault(); void openUrl("https://aka.ms/MinecraftEULA"); }}>Minecraft EULA</Link>,
                  value: <code className="inline-code">eula=true</code>,
                }} />
              </p>
              <div className="mc-actions">
                <Button variant="primary" onPress={acceptEula}>
                  <ShieldCheck size={15} />
                  {t("Accept EULA")}
                </Button>
                <Button
                  variant="secondary"
                  onPress={() => invoke("open_folder", { path: project.path })}
                >
                  <FolderOpen size={15} />
                  {t("Open folder")}
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {info.jar && info.eulaAccepted && (
        <ExposeSection projectId={project.id} port={info.port} lanIp={info.lanIp} props={props} />
      )}

      {props && props.length > 0 && (
        <div className="mc-props-section">
          <div className="mc-props-head">server.properties</div>
          <div className="mc-props">
            {props.map((p) => (
              <Label key={p.key} className="mc-prop">
                <span className="mc-prop-key" title={p.key}>{p.key}</span>
                <Input
                  className="mc-prop-val"
                  defaultValue={p.value}
                  spellCheck={false}
                  onBlur={(e) => {
                    const v = e.target.value;
                    if (v !== p.value) {
                      p.value = v;
                      saveProp(p.key, v);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  }}
                />
              </Label>
            ))}
          </div>
          <p className="dim mc-props-note">{t("Restart the server to apply changes.")}</p>
        </div>
      )}
    </div>
  );
}
