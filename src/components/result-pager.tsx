import { useLayoutEffect, useRef, useState } from "react";
import styled from "styled-components";
import { useLanguage } from "../language";

const Bar = styled.nav<{ $stacked: boolean }>`
  display: flex;
  flex-direction: ${(props) => (props.$stacked ? "column" : "row")};
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: ${(props) => (props.$stacked ? "12px" : "22px")};
  width: fit-content;
  max-width: 100%;
  margin: 18px auto 0;
  color: #c5d0da;
  font-size: 14px;
`;

const Pages = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
`;

const PageButton = styled.button<{ $active?: boolean }>`
  min-width: 34px;
  padding: 6px 10px;
  border-radius: 6px;
  border: 1px solid ${(props) => (props.$active ? "#8ab4ff" : "#3a4654")};
  background: ${(props) => (props.$active ? "#1d4f91" : "#15191e")};
  color: #fff;
  cursor: pointer;
`;

const SizeLabel = styled.label`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
`;

const SizeSelect = styled.select`
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid #3a4654;
  background: #15191e;
  color: #fff;
`;

export const PAGE_SIZES = [20, 50, 100] as const;

export function ResultPager({
  page,
  pageCount,
  pageSize,
  onPage,
  onPageSize,
}: {
  page: number;
  pageCount: number;
  pageSize: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}) {
  const { t } = useLanguage();
  const buttons = pageWindow(page, pageCount);
  const barRef = useRef<HTMLElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const sizeRef = useRef<HTMLLabelElement>(null);
  const [stacked, setStacked] = useState(false);

  useLayoutEffect(() => {
    const measure = () => {
      const bar = barRef.current;
      const pages = pagesRef.current;
      const size = sizeRef.current;
      const available = bar?.parentElement?.clientWidth ?? 0;
      if (!pages || !size || available <= 0) return;
      setStacked(pages.scrollWidth + size.scrollWidth + 22 > available);
    };
    measure();
    const parent = barRef.current?.parentElement;
    if (!parent || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [page, pageCount, pageSize, buttons.length]);

  return (
    <Bar ref={barRef} $stacked={stacked} aria-label={t("pager.perPage")}>
      <Pages ref={pagesRef}>
        {pageCount > 1 ? (
          <PageButton type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            {t("pager.prev")}
          </PageButton>
        ) : null}
        {buttons.map((item, index) =>
          item === "…" ? (
            <span key={`gap-${index}`}>…</span>
          ) : (
            <PageButton
              key={item}
              type="button"
              $active={item === page}
              onClick={() => onPage(item)}
            >
              {item}
            </PageButton>
          )
        )}
        {pageCount > 1 ? (
          <PageButton type="button" disabled={page >= pageCount} onClick={() => onPage(page + 1)}>
            {t("pager.next")}
          </PageButton>
        ) : null}
      </Pages>
      <SizeLabel ref={sizeRef}>
        {t("pager.perPage")}
        <SizeSelect
          value={pageSize}
          onChange={(event) => onPageSize(Number(event.target.value))}
        >
          {PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </SizeSelect>
      </SizeLabel>
    </Bar>
  );
}

function pageWindow(page: number, pageCount: number): Array<number | "…"> {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);
  const items: Array<number | "…"> = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(pageCount - 1, page + 1);
  if (start > 2) items.push("…");
  for (let value = start; value <= end; value += 1) items.push(value);
  if (end < pageCount - 1) items.push("…");
  items.push(pageCount);
  return items;
}
