import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type TransitionEvent as ReactTransitionEvent,
} from "react";
import styled from "styled-components";
import bannerConfig from "../image_assets/banners/banners.json";
import { useLanguage } from "../language";

const bannerAssets = import.meta.glob<string>(
  "../image_assets/banners/*.{png,jpg,jpeg,webp,svg}",
  { eager: true, query: "?url", import: "default" }
);

const banners = bannerConfig.map(({ image, url }) => {
  const src = bannerAssets[`../image_assets/banners/${image}`];
  if (!src) {
    throw new Error(`Banner image "${image}" is missing from image_assets/banners.`);
  }
  return { src, url };
});

const trackBanners =
  banners.length > 1
    ? [banners[banners.length - 1], ...banners, banners[0]]
    : banners;

const Main = styled.main`
  width: 100%;
  max-width: 1240px;
  margin: 0 auto;
  padding: 8px 0 40px;
  box-sizing: border-box;
`;

const BannerFrame = styled.section`
  position: relative;
  width: min(100%, 900px);
  margin: 0 auto;
  overflow: hidden;
  border: 1px solid #2d485e;
  border-radius: 12px;
  background: #101b28;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
  touch-action: pan-y;
  cursor: grab;
`;

const BannerTrack = styled.div<{ $position: number; $transitioning: boolean }>`
  display: flex;
  width: 100%;
  transform: translateX(-${({ $position }) => $position}%);
  transition: ${({ $transitioning }) =>
    $transitioning ? "transform 750ms cubic-bezier(0.22, 0.7, 0.25, 1)" : "none"};
  will-change: transform;

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

const BannerLink = styled.a`
  display: block;
  flex: 0 0 100%;
  line-height: 0;

  img {
    display: block;
    width: 100%;
    aspect-ratio: 2000 / 640;
    object-fit: cover;
  }
`;

const Arrow = styled.button`
  position: absolute;
  top: 50%;
  right: 14px;
  transform: translateY(-50%);
  width: 44px;
  height: 44px;
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: 50%;
  background: rgba(5, 12, 22, 0.72);
  color: white;
  font-size: 26px;
  cursor: pointer;

  &:hover {
    background: rgba(5, 12, 22, 0.95);
  }
`;

const PauseButton = styled.button`
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 1;
  padding: 8px 12px;
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: 8px;
  background: rgba(5, 12, 22, 0.78);
  color: white;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background: rgba(5, 12, 22, 0.96);
  }
`;

const Dots = styled.div`
  position: absolute;
  right: 0;
  bottom: 14px;
  left: 0;
  display: flex;
  justify-content: center;
  gap: 8px;
`;

const Dot = styled.span<{ $active: boolean }>`
  width: ${({ $active }) => ($active ? "24px" : "9px")};
  height: 9px;
  padding: 0;
  border: 0;
  border-radius: 99px;
  background: ${({ $active }) => ($active ? "#fff" : "rgba(255,255,255,.55)")};
  transition: width 0.2s ease;
`;

export default function Home() {
  const { t } = useLanguage();
  const [slideIndex, setSlideIndex] = useState(banners.length > 1 ? 1 : 0);
  const [transitioning, setTransitioning] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const swipeStartX = useRef<number | null>(null);
  const suppressClickUntil = useRef(0);
  const bannerTrackRef = useRef<HTMLDivElement>(null);
  const isAdvancingRef = useRef(false);
  const advanceTimeoutRef = useRef<number | null>(null);

  const unlockAdvance = useCallback(() => {
    isAdvancingRef.current = false;
    if (advanceTimeoutRef.current !== null) {
      window.clearTimeout(advanceTimeoutRef.current);
      advanceTimeoutRef.current = null;
    }
  }, []);

  const snapToEquivalentSlide = useCallback((targetIndex: number) => {
    setTransitioning(false);
    setSlideIndex(targetIndex);
    window.requestAnimationFrame(() => {
      if (bannerTrackRef.current) {
        void bannerTrackRef.current.offsetWidth;
      }
      window.requestAnimationFrame(() => {
        setTransitioning(true);
        unlockAdvance();
      });
    });
  }, [unlockAdvance]);

  const moveBannerForward = useCallback(() => {
    if (banners.length < 2 || isAdvancingRef.current) return;
    isAdvancingRef.current = true;
    setSlideIndex((current) => Math.min(current + 1, banners.length + 1));
    advanceTimeoutRef.current = window.setTimeout(unlockAdvance, 1100);
  }, [unlockAdvance]);

  useEffect(() => {
    if (banners.length < 2 || isPaused) return;
    const timer = window.setInterval(() => {
      moveBannerForward();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isPaused, moveBannerForward]);

  useEffect(() => {
    if (
      banners.length < 2 ||
      (slideIndex !== 0 && slideIndex !== banners.length + 1)
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      snapToEquivalentSlide(slideIndex === 0 ? banners.length : 1);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [slideIndex, snapToEquivalentSlide]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest("button")) return;
    swipeStartX.current = event.clientX;
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const startX = swipeStartX.current;
    swipeStartX.current = null;
    if (startX === null || Math.abs(startX - event.clientX) < 48) return;
    event.preventDefault();
    suppressClickUntil.current = Date.now() + 500;
    moveBannerForward();
  };

  const handleBannerClick = (event: ReactMouseEvent<HTMLElement>) => {
    if (Date.now() > suppressClickUntil.current) return;
    if (event.target instanceof Element && event.target.closest("button")) return;
    event.preventDefault();
    event.stopPropagation();
  };

  const handleBannerTransitionEnd = (event: ReactTransitionEvent<HTMLDivElement>) => {
    if (event.propertyName !== "transform") return;
    if (slideIndex === 0 || slideIndex === banners.length + 1) {
      snapToEquivalentSlide(slideIndex === 0 ? banners.length : 1);
      return;
    }
    unlockAdvance();
  };

  return (
    <Main>
      {banners.length > 0 && (
        <BannerFrame
          aria-label={t("home.featuredBanners")}
          aria-roledescription="carousel"
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            swipeStartX.current = null;
          }}
          onClickCapture={handleBannerClick}
        >
          <BannerTrack
            ref={bannerTrackRef}
            $position={banners.length > 1 ? slideIndex * 100 : 0}
            $transitioning={transitioning && banners.length > 1}
            onTransitionEnd={handleBannerTransitionEnd}
          >
            {trackBanners.map((banner, trackIndex) => {
              const bannerIndex =
                banners.length > 1
                  ? (trackIndex - 1 + banners.length) % banners.length
                  : 0;
              const isActive = bannerIndex === (slideIndex - 1 + banners.length) % banners.length;
              return (
                <BannerLink
                  key={`${banner.src}-${trackIndex}`}
                  href={banner.url}
                  aria-hidden={!isActive}
                  aria-label={t("home.openBanner", { number: bannerIndex + 1 })}
                  tabIndex={isActive ? 0 : -1}
                >
                  <img
                    src={banner.src}
                    alt={t("home.bannerAlt", { number: bannerIndex + 1 })}
                  />
                </BannerLink>
              );
            })}
          </BannerTrack>
          {banners.length > 1 && (
            <>
              <PauseButton
                type="button"
                aria-label={t(isPaused ? "home.resumeRotation" : "home.pauseRotation")}
                aria-pressed={isPaused}
                onClick={() => setIsPaused((paused) => !paused)}
              >
                {isPaused ? t("home.play") : t("home.pause")}
              </PauseButton>
              <Arrow
                type="button"
                aria-label={t("home.nextBanner")}
                onClick={moveBannerForward}
              >
                ›
              </Arrow>
              <Dots aria-hidden="true">
                {banners.map((banner, index) => (
                  <Dot
                    key={`${banner.src}-${index}`}
                    $active={index === (slideIndex - 1 + banners.length) % banners.length}
                  />
                ))}
              </Dots>
            </>
          )}
        </BannerFrame>
      )}

    </Main>
  );
}
