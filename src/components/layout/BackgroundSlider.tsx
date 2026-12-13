import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import bird from '../../images/bird.jpg';
import girl from '../../images/girl.jpg';
import kids from '../../images/kids.jpg';
import ladies from '../../images/ladies.jpg';

const IMAGES = [bird, girl, kids, ladies];

interface BackgroundSliderProps {
  className?: string;
}

export const BackgroundSlider: React.FC<BackgroundSliderProps> = ({ className = '' }) => {
  const shouldReduceMotion = useReducedMotion();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [opacity, setOpacity] = useState(1);
  const timeoutRef = useRef<number | null>(null);
  const transitionTimeoutRef = useRef<number | null>(null);

  const SLIDE_DURATION = 6000;
  const FADE_DURATION = 1200;

  useEffect(() => {
    if (shouldReduceMotion) {
      return;
    }

    const startSlideShow = () => {
      timeoutRef.current = window.setTimeout(() => {
        setIsTransitioning(true);
        setOpacity(0);

        transitionTimeoutRef.current = window.setTimeout(() => {
          setCurrentIndex((prev) => (prev + 1) % IMAGES.length);
          setIsTransitioning(false);
          setOpacity(1);
          startSlideShow();
        }, FADE_DURATION);
      }, SLIDE_DURATION);
    };

    startSlideShow();

    return () => {
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      if (transitionTimeoutRef.current) window.clearTimeout(transitionTimeoutRef.current);
    };
  }, [shouldReduceMotion]);

  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 z-0 bg-cover bg-center ${className}`}
      style={{
        backgroundImage: `url("${IMAGES[currentIndex]}")`,
        opacity,
        transition: shouldReduceMotion ? 'none' : `opacity ${FADE_DURATION}ms ease-in-out`,
      }}
    />
  );
};