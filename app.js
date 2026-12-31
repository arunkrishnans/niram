(() => {
  const settings = EVENT_CONFIG;
  const eventInfo = settings?.EVENTS?.[settings.CURRENT_EVENT];
  const form = document.getElementById('rsvp-form');
  const guestInvite = document.getElementById('guest-invite');
  const attendanceDetails = document.getElementById('attendance-details');
  const guestsSection = document.getElementById('guests-section');
  const guestList = document.getElementById('guest-list');
  const formMessage = document.getElementById('form-message');
  const successPanel = document.getElementById('success-panel');
  const submitButton = form.querySelector('[type="submit"]');
  const maxGuests = 12;

  if (!eventInfo) {
    document.getElementById('event-title').textContent = 'Celebration RSVP';
    showMessage('Choose a valid event in config.js before publishing this page.');
    submitButton.disabled = true;
    return;
  }

  document.documentElement.dataset.theme = eventInfo.theme || 'winter';
  document.title = `NIRAM · ${eventInfo.shortName || eventInfo.name} RSVP`;
  document.getElementById('event-title').textContent = eventInfo.name;
  document.querySelector('.event-inline-name').textContent = `NIRAM ${eventInfo.name}`;
  document.getElementById('footer-event').textContent = eventInfo.name;
  document.getElementById('success-message').textContent = `We can’t wait to celebrate ${eventInfo.shortName || 'with you'}!`;
  if (eventInfo.theme === 'winter') {
    const snowLayer = document.querySelector('.ambient');
    for (let index = 0; index < 22; index += 1) {
      const flake = document.createElement('span');
      flake.textContent = '❄';
      flake.setAttribute('aria-hidden', 'true');
      snowLayer.append(flake);
    }
    snowLayer.querySelectorAll('span').forEach((flake, index) => {
      flake.textContent = '❄';
      flake.style.left = `${(index * 37 + 9) % 100}%`;
      flake.style.animationDuration = `${16 + (index * 7) % 15}s`;
      flake.style.animationDelay = `${-((index * 11) % 27)}s`;
      flake.style.fontSize = `${11 + (index * 5) % 12}px`;
    });
  }

  if (eventInfo.bannerImageUrl) {
    try {
      const banner = new URL(eventInfo.bannerImageUrl);
      if (banner.protocol === 'https:' || banner.protocol === 'http:') {
        document.querySelector('.ambient').style.backgroundImage = `linear-gradient(rgba(255,250,250,.84),rgba(255,250,250,.9)),url("${banner.href.replaceAll('"', '%22')}")`;
        document.querySelector('.ambient').classList.add('has-banner');
      }
    } catch (_) {
      // Keep the built-in themed artwork if the optional image URL is invalid.
    }
  }

  function showMessage(message) {
    formMessage.textContent = message;
    formMessage.hidden = false;
    formMessage.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function clearMessage() {
    formMessage.textContent = '';
    formMessage.hidden = true;
  }

  function selectedValue(name) {
    return form.querySelector(`input[name="${name}"]:checked`)?.value || '';
  }

  function appendGuest() {
    if (guestList.children.length >= maxGuests) {
      showMessage(`You can add up to ${maxGuests} guests to one RSVP.`);
      return;
    }
    const fragment = document.getElementById('guest-template').content.cloneNode(true);
    const card = fragment.querySelector('.guest-card');
    const number = guestList.children.length + 1;
    card.querySelector('.guest-count').textContent = `Guest ${number}`;
    card.querySelectorAll('[data-field="above12"]').forEach((input) => { input.name = `guestAbove12-${number}`; });
    card.querySelector('.remove-guest').addEventListener('click', () => {
      card.remove();
      renumberGuests();
    });
    guestList.append(fragment);
    guestsSection.hidden = false;
    clearMessage();
  }

  function renumberGuests() {
    [...guestList.querySelectorAll('.guest-card')].forEach((card, index) => {
      card.querySelector('.guest-count').textContent = `Guest ${index + 1}`;
      card.querySelectorAll('[data-field="above12"]').forEach((input) => { input.name = `guestAbove12-${index + 1}`; });
    });
    guestsSection.hidden = guestList.children.length === 0;
  }

  function updateGuestQuestions() {
    const attending = selectedValue('attending');
    const adults = form.elements.adultCount;
    const children = form.elements.childCount;
    const guestChoices = form.querySelectorAll('input[name="bringingGuest"]');
    adults.readOnly = attending !== 'Yes';
    children.readOnly = attending !== 'Yes';
    adults.min = attending === 'Yes' ? '1' : '0';
    if (attending !== 'Yes') {
      adults.value = '0';
      children.value = '0';
      guestChoices.forEach((input) => {
        input.checked = input.value === 'No';
        input.disabled = true;
      });
      guestList.replaceChildren();
      guestsSection.hidden = true;
      form.querySelectorAll('input[name="foodPreference"]').forEach((input) => {
        input.checked = false;
        input.disabled = true;
      });
      attendanceDetails.classList.add('not-attending');
    } else {
      if (adults.value === '0') adults.value = '';
      if (children.value === '0') children.value = '';
      guestChoices.forEach((input) => { input.disabled = false; });
      form.querySelectorAll('input[name="foodPreference"]').forEach((input) => { input.disabled = false; });
      attendanceDetails.classList.remove('not-attending');
    }
  }

  function updateGuestDetails() {
    const shouldShow = selectedValue('bringingGuest') === 'Yes';
    guestsSection.hidden = !shouldShow || guestList.children.length === 0;
    if (shouldShow && guestList.children.length === 0) appendGuest();
    clearMessage();
  }

  form.querySelectorAll('input[name="attending"]').forEach((input) => input.addEventListener('change', updateGuestQuestions));
  form.querySelectorAll('input[name="bringingGuest"]').forEach((input) => input.addEventListener('change', updateGuestDetails));
  document.getElementById('add-guest').addEventListener('click', appendGuest);
  form.addEventListener('input', (event) => {
    event.target.closest('.field')?.classList.remove('invalid');
    clearMessage();
  });

  function validateForm() {
    form.querySelectorAll('.field.invalid').forEach((field) => field.classList.remove('invalid'));
    form.querySelectorAll('[data-error]').forEach((node) => { node.textContent = ''; });
    const attending = selectedValue('attending');
    let invalidInput = null;
    [...form.querySelectorAll('.field input:required, .field select:required')].forEach((input) => {
      if (input.closest('[hidden]')) return;
      if (!input.checkValidity()) {
        input.closest('.field')?.classList.add('invalid');
        if (!invalidInput) invalidInput = input;
        const error = input.closest('.field')?.querySelector('.field-error');
        if (error) error.textContent = input.validity.typeMismatch ? 'Enter a valid email address.' : 'Please complete this field.';
      }
    });
    if (!attending) document.querySelector('[data-error="attending"]').textContent = 'Please choose whether you’ll be attending.';
    if (!selectedValue('bringingGuest')) document.querySelector('[data-error="bringingGuest"]').textContent = 'Please choose yes or no.';
    const valid = form.elements.fullName.checkValidity()
      && form.elements.adultCount.checkValidity()
      && form.elements.childCount.checkValidity()
      && Boolean(attending)
      && Boolean(selectedValue('bringingGuest'))
      && (selectedValue('bringingGuest') !== 'Yes' || [...guestList.querySelectorAll('input:required, select:required')].every((input) => input.checkValidity()));
    if (!valid && invalidInput) invalidInput.focus({ preventScroll: false });
    else if (!attending) form.querySelector('input[name="attending"]')?.focus();
    else if (!selectedValue('bringingGuest')) form.querySelector('input[name="bringingGuest"]')?.focus();
    return valid;
  }

  function guestData() {
    if (selectedValue('bringingGuest') !== 'Yes') return [];
    return [...guestList.querySelectorAll('.guest-card')].map((card) => ({
      guestName: card.querySelector('[data-field="guestName"]').value.trim(),
      above12: card.querySelector('[data-field="above12"]:checked')?.value || '',
      inviterName: form.elements.fullName.value.trim(),
    }));
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearMessage();
    if (!validateForm()) {
      showMessage('Please check the highlighted fields and complete your RSVP.');
      return;
    }
    if (!settings.GOOGLE_APPS_SCRIPT_URL || !/^https:\/\/script\.google\.com\/macros\/s\//.test(settings.GOOGLE_APPS_SCRIPT_URL)) {
      showMessage('The RSVP is ready, but the Google Sheets connection has not been configured yet. Please contact the organizer.');
      return;
    }

    const payload = {
      eventKey: settings.CURRENT_EVENT,
      eventName: eventInfo.name,
      fullName: form.elements.fullName.value.trim(),
      attending: selectedValue('attending'),
      adultCount: Number(form.elements.adultCount.value),
      childCount: Number(form.elements.childCount.value || 0),
      foodPreference: selectedValue('foodPreference'),
      bringingGuest: selectedValue('bringingGuest'),
      guests: guestData(),
      submittedAt: new Date().toISOString(),
    };
    submitButton.disabled = true;
    submitButton.querySelector('span:first-child').textContent = 'Sending…';
    try {
      const body = new URLSearchParams({ payload: JSON.stringify(payload) });
      await fetch(settings.GOOGLE_APPS_SCRIPT_URL, { method: 'POST', mode: 'no-cors', body });
      form.hidden = true;
      successPanel.hidden = false;
      successPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (error) {
      showMessage('We couldn’t send your RSVP. Please check your connection and try again. Your answers are still here.');
    } finally {
      submitButton.disabled = false;
      submitButton.querySelector('span:first-child').textContent = 'Send my RSVP';
    }
  });

  document.getElementById('edit-response').addEventListener('click', () => {
    successPanel.hidden = true;
    form.hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
})();
