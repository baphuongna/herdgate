/*
 * Kit recipe — SubagentTree: một pane Pi và các subagent Herdgate Agents nó mở, vẽ bằng nguyên
 * component vendor `agent-tree` (blueprint §13.9 đợt 5). Recipe chỉ nối dữ liệu và đổi chữ.
 *
 * Vendor không nhận nhãn: tên trạng thái ("Running", "Needs you"…), dòng tóm tắt ("3 agents · 1
 * running") và số tiền là tiếng Anh trong bundle. Giống AgentBoard, recipe đưa chữ của kit ra làm
 * biến CSS (`treeWords`) và kit.css hiện chữ đó thay chữ vendor, theo `data-status` của nhãn trạng
 * thái — không sửa gì trong vendor/. Dòng tóm tắt và tiền (plugin không tính tiền) bị ẩn; view tự
 * viết tóm tắt của mình bằng `t()`. Nhãn đọc màn hình của vendor vẫn tiếng Anh (như AgentBoard).
 */
import type { CSSProperties, ReactNode } from "react";
import VendorAgentTree from "@confluence/components/agent-tree/index";
import { useT, type Translator } from "@/lib/i18n";
import type { SubagentNode, TreeStatus } from "@/lib/client/subagents";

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

export interface SubagentTreeProps {
  root: SubagentNode;
  title: string;
  selected?: string;
  onSelect?: (nodeId: string) => void;
  /** Nội dung nhỏ gắn dưới một nút (huy hiệu giữ, worktree…), theo id nút. */
  extraFor?: (nodeId: string) => ReactNode;
  testId?: string;
}

type VendorNode = SubagentNode & { extra?: ReactNode; children: VendorNode[] };
const withExtra = (node: SubagentNode, extraFor?: (id: string) => ReactNode): VendorNode => {
  const extra = extraFor?.(node.id);
  return { ...node, ...(extra != null ? { extra } : {}), children: node.children.map((child) => withExtra(child, extraFor)) };
};

export function SubagentTree({ root, title, selected, onSelect, extraFor, testId }: SubagentTreeProps) {
  const { t } = useT();
  return (
    <div className="hv-subagent-tree" data-testid={testId} style={treeWords(t) as CSSProperties}>
      <AgentTree
        root={withExtra(root, extraFor)}
        title={title}
        selected={selected}
        onSelect={onSelect == null ? undefined : (node: { id: string }) => onSelect(node.id)}
        formatCost={() => ""}
      />
    </div>
  );
}
