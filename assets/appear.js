const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

if ('IntersectionObserver' in window && !motion.matches) {
  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('entered');
        seen.unobserve(entry.target);
      }
    }
  }, {threshold: 0.08});

  document.querySelectorAll('.services-heading, .service, .inquiry, .work-band h2, .steps li, .contact-grid')
    .forEach((section) => seen.observe(section));
}
