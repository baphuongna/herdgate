/*
 * Kit recipe — SubagentTree: một pane Pi và các subagent Herdgate Agents nó mở, vẽ bằng nguyên
 * component vendor `agent-tree` (blueprint §13.9 đợt 5; hình học theo `screens/agent-tasks`).
 * Recipe chỉ nối dữ liệu và đổi chữ.
 *
 * Vendor không nhận nhãn: tên trạng thái ("Running", "Needs you"…), dòng tóm tắt ("3 agents · 1
 * running") và số tiền là tiếng Anh trong bundle. Giống AgentBoard, recipe đưa chữ của kit ra làm
 * biến CSS (`treeWords`) và kit.css hiện chữ đó thay chữ vendor, theo `data-status` của nhãn trạng
 * thái — không sửa gì trong vendor/. Dòng tóm tắt và tiền (plugin không tính tiền) bị ẩn; view tự
 * viết tóm tắt của mình bằng `t()`. Nhãn đọc màn hình của vendor vẫn tiếng Anh (như AgentBoard).
 *
 * Dưới mỗi nút là đúng những gì dữ liệu có (`SubagentNode`), không phải hình mẫu của vendor: một vòng
 * kiểm khi request đã chạy kiểm chuẩn (`verification.summary`), "cần bạn" khi nút ở làn `waiting`, và
 * nhánh/commit/báo cáo khi nguồn đã nói. `agent-tasks` vẽ cả bước và thời lượng từng bước — `Subagent`
 * chỉ có `createdAt` và một sự kiện của `agents.timeline` không mang chữ, nên ở đây không có bước nào
 * để vẽ; dòng thời gian là việc của `RunTimeline` (một lần đọc riêng, chỉ khi panel mở).
 *
 * Bàn phím (`agent-tasks`' roving tabindex): vendor đặt `tabIndex=0` trên MỌI nút bấm được, tức cả cây
 * là một chuỗi Tab dài. Recipe giữ đúng một điểm dừng Tab trong cây và đi bằng ↑ ↓ Home End; Enter/Space
 * vẫn do vendor xử lý.
 */
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import VendorAgentTree from "@tavrix/components/agent-tree/index";
import { useT, type Translator } from "@/lib/i18n";
import { checkShare, type SubagentChecks, type SubagentFact, type SubagentNode, type TreeStatus } from "@/lib/client/subagents";

/** Vendor viết bằng JS (`@ts-nocheck`), TS suy ra mọi prop là bắt buộc; đây là phần recipe dùng. */
type VendorTreeProps = {
  root: unknown;
  title?: string;
  selected?: string;
  onSelect?: (node: { id: string }) => void;
  formatCost?: (cost: number) => string;
};
const AgentTree = VendorAgentTree as unknown as (props: VendorTreeProps) => ReactNode;

const STATUSES: readonly TreeStatus[] = ["queued", "running", "waiting", "done", "failed", "stopped"];

/** Chữ của kit cho các chỗ vendor viết tiếng Anh; giá trị là chuỗi CSS có ngoặc (xem boardWords). */
export function treeWords(t: Translator["t"]): Record<`--hv-agt-${string}`, string> {
  return Object.fromEntries(STATUSES.map((status) => [`--hv-agt-${status}`, JSON.stringify(t(`agents5.status.${status}`))])) as Record<`--hv-agt-${string}`, string>;
}

/** "42/48" — dạng gọn của một lần kiểm; dấu phân cách là "/" chứ không phải "·" (G63). */
const checksText = (checks: SubagentChecks): string => `${checks.pass}/${checks.total}`;

export interface SubagentTreeProps {
  root: SubagentNode;
  title: string;
  selected?: string;
  onSelect?: (nodeId: string) => void;
  /**
   * Nội dung nhỏ gắn dưới một nút (huy hiệu giữ, worktree…), theo id nút. Recipe tự vẽ phần dữ liệu
   * của `SubagentNode` (vòng kiểm, "cần bạn", nhánh/commit); `extraFor` là chỗ view thêm thứ của nó.
   */
  extraFor?: (nodeId: string) => ReactNode;
  testId?: string;
}

const RING = { size: 14, r: 6, circumference: 2 * Math.PI * 6 } as const;

/** Vòng kiểm của một lần chạy thử: phần đã xanh, và một sắc đỏ khi có bộ hỏng. */
function CheckRing({ checks, label }: { checks: SubagentChecks; label: string }) {
  const share = checkShare(checks);
  const bad = checks.fail + checks.timeout + checks.refused > 0;
  return (
    <svg className="hv-agt-check" viewBox={`0 0 ${RING.size} ${RING.size}`} width={RING.size} height={RING.size} role="img" aria-label={label} data-bad={bad ? "" : undefined}>
      <circle cx={RING.size / 2} cy={RING.size / 2} r={RING.r} fill="none" stroke="currentColor" strokeWidth={1.5} opacity={0.28} />
      {share > 0 && (
        <circle
          cx={RING.size / 2}
          cy={RING.size / 2}
          r={RING.r}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeDasharray={`${RING.circumference * share} ${RING.circumference}`}
          transform={`rotate(-90 ${RING.size / 2} ${RING.size / 2})`}
        />
      )}
    </svg>
  );
}

/** Dòng dữ kiện của một nút: chỉ những gì nguồn đã nói, mỗi thứ một nhãn. */
function Facts({ facts, attempt }: { facts: readonly SubagentFact[]; attempt?: { n: number; of: number | null } }) {
  const { t } = useT();
  if (facts.length === 0 && attempt == null) return null;
  return (
    <p className="hv-agt-facts">
      {attempt != null && (
        <span className="hv-agt-fact" data-kind="attempt">
          {t("agents5.tree.attempt", { n: attempt.n, of: attempt.of ?? "—" })}
        </span>
      )}
      {facts.map((fact) => (
        <span key={fact.kind} className="hv-agt-fact" data-kind={fact.kind} title={fact.title}>
          <span className="hv-agt-fact__key">{t(`agents5.tree.${fact.kind}`)}</span> {fact.value}
        </span>
      ))}
    </p>
  );
}

type VendorNode = SubagentNode & { extra?: ReactNode; children: VendorNode[] };

const withExtra = (node: SubagentNode, extraFor: ((id: string) => ReactNode) | undefined, needs: string): VendorNode => {
  const own = extraFor?.(node.id);
  // "Cần bạn" chỉ trên nút của một worker: gốc (`parent:`) và nút nhóm (`flow:`) đã nói cùng điều đó bằng nhãn
  // trạng thái của chúng, nên một huy hiệu ở đó chỉ lặp lại lần nữa.
  const waiting = node.status === "waiting" && !node.id.startsWith("parent:") && !node.id.startsWith("flow:");
  const drawn = node.checks != null || node.facts != null || node.attempt != null || waiting || own != null;
  // "Needs you" là chữ của làn `waiting`, không phải một câu thứ hai; nó đứng cạnh vòng kiểm khi có cả hai.
  const extra = drawn
    ? (
      <>
        {(node.checks != null || waiting) && (
          <span className="hv-agt-check-row">
            {node.checks != null && <CheckRing checks={node.checks} label={checksText(node.checks)} />}
            {node.checks != null && <span className="hv-agt-check-row__text">{checksText(node.checks)}</span>}
            {waiting && <span className="hv-agt-needs">{needs}</span>}
          </span>
        )}
        <Facts facts={node.facts ?? []} attempt={node.attempt} />
        {own}
      </>
    )
    : undefined;
  return { ...node, ...(extra != null ? { extra } : {}), children: node.children.map((child) => withExtra(child, extraFor, needs)) };
};

/** Ô bấm được của vendor, trong đúng thứ tự Tab của nó. */
const NODES = ".ui-agtc__node[data-clickable]";

/**
 * Một điểm dừng Tab cho cả cây (roving tabindex, như `agent-tasks`): nút đang giữ `tabindex=0` là nút đang
 * chọn (vendor đánh `aria-current`), không có thì nút đầu; ↑ ↓ ← → Home End đi giữa các nút theo đúng thứ
 * tự của vendor, Tab ra khỏi cây như một widget. Enter/Space vẫn do vendor xử lý, và chọn nút là điểm dừng
 * Tab đi theo nó ở lần vẽ sau. Danh sách đọc lại mỗi 5 s: điểm dừng giữ theo chỉ số, không theo tên.
 */
function useRovingNodes<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const at = useRef(0);
  const apply = (): void => {
    const nodes = [...(ref.current?.querySelectorAll<HTMLElement>(NODES) ?? [])];
    if (nodes.length === 0) return;
    const current = Math.min(nodes.length - 1, Math.max(0, at.current));
    nodes.forEach((node, index) => { node.tabIndex = index === current ? 0 : -1; });
  };
  // Vendor vẽ lại mỗi khi danh sách đọc về (5 s/lần): luật một điểm dừng Tab phải được đặt lại sau mỗi lần vẽ.
  useEffect(apply);
  useEffect(() => {
    const host = ref.current;
    if (host == null) return;
    const remember = (event: FocusEvent): void => {
      const nodes = [...host.querySelectorAll<HTMLElement>(NODES)];
      const index = nodes.indexOf((event.target as HTMLElement | null)?.closest<HTMLElement>(NODES) ?? host);
      if (index >= 0) at.current = index;
    };
    host.addEventListener("focusin", remember);
    return () => host.removeEventListener("focusin", remember);
  }, []);
  const onKeyDown = (event: React.KeyboardEvent<T>): void => {
    const host = ref.current;
    if (host == null) return;
    const nodes = [...host.querySelectorAll<HTMLElement>(NODES)];
    const from = nodes.indexOf((event.target as HTMLElement | null)?.closest<HTMLElement>(NODES) ?? host);
    if (from < 0) return;
    const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1
      : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
    const next = event.key === "Home" ? 0
      : event.key === "End" ? nodes.length - 1
        : step === 0 ? -1 : Math.min(nodes.length - 1, Math.max(0, from + step));
    if (next < 0) return;
    event.preventDefault();
    at.current = next;
    nodes.forEach((node, index) => { node.tabIndex = index === next ? 0 : -1; });
    nodes[next]?.focus({ preventScroll: false });
  };
  return { ref, onKeyDown };
}

export function SubagentTree({ root, title, selected, onSelect, extraFor, testId }: SubagentTreeProps) {
  const { t } = useT();
  const area = useRovingNodes<HTMLDivElement>();
  return (
    <div
      className="hv-subagent-tree"
      data-testid={testId}
      style={treeWords(t) as CSSProperties}
      ref={area.ref}
      onKeyDown={area.onKeyDown}
    >
      <AgentTree
        root={withExtra(root, extraFor, t("pane.lane.waiting"))}
        title={title}
        selected={selected}
        onSelect={onSelect == null ? undefined : (node: { id: string }) => onSelect(node.id)}
        formatCost={() => ""}
      />
    </div>
  );
}
