(() => {
  const settings = EVENT_CONFIG;
  const eventInfo = settings?.EVENTS?.[settings.CURRENT_EVENT];
  const form = document.getElementById('rsvp-form');
  const guestInvite = document.getElementById('guest-invite');
  const attendanceDetails = document.getElementById('attendance-details');
  const foodField = form.querySelector('.food-field');
  const guestsSection = document.getElementById('guests-section');
  const guestList = document.getElementById('guest-list');
  const formMessage = document.getElementById('form-message');
  const successPanel = document.getElementById('success-panel');
  const submitButton = form.querySelector('[type="submit"]');
  const submissionLoader = document.getElementById('rsvp-loader');
  const submissionStatus = document.getElementById('rsvp-loader-status');
  let isSubmitting = false;
  const maxGuests = 12;
  const storageKey = `niram-rsvp:${settings.CURRENT_EVENT}`;
  const retentionMs = 40 * 24 * 60 * 60 * 1000;

  function createResponseId() {
    return globalThis.crypto?.randomUUID?.()
      || `rsvp-${Date.now()}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  }

  function readSavedResponse() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (!saved || !saved.payload || saved.expiresAt <= Date.now()) {
        localStorage.removeItem(storageKey);
        return null;
      }
      saved.hasSubmitted = saved.hasSubmitted ?? Boolean(saved.submitted);
      return saved;
    } catch (_) {
      return null;
    }
  }

  let savedResponse = readSavedResponse();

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

  function capturePayload() {
    return {
      eventKey: settings.CURRENT_EVENT,
      eventName: eventInfo.name,
      fullName: form.elements.fullName.value.trim(),
      attending: selectedValue('attending'),
      adultCount: Number(form.elements.adultCount.value || 0),
      childCount: Number(form.elements.childCount.value || 0),
      foodPreference: selectedValue('foodPreference'),
      bringingGuest: selectedValue('bringingGuest'),
      guests: guestData(),
    };
  }

  function saveResponseLocally(payload, submitted = false) {
    const now = Date.now();
    savedResponse = {
      responseId: savedResponse?.responseId || createResponseId(),
      payload,
      submitted,
      hasSubmitted: submitted || Boolean(savedResponse?.hasSubmitted),
      savedAt: now,
      expiresAt: now + retentionMs,
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(savedResponse));
    } catch (_) {
      showMessage('This browser could not save your response. You can still submit it, but editing later on this device may not be available.');
    }
    updateSavedStatus();
    return savedResponse;
  }

  function updateSavedStatus() {
    const status = document.getElementById('draft-status');
    if (!savedResponse) {
      status.hidden = true;
      submitButton.querySelector('span:first-child').textContent = 'Send my RSVP';
      return;
    }
    status.hidden = false;
    const expiry = new Date(savedResponse.expiresAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    document.getElementById('draft-status-text').textContent = savedResponse.submitted
      ? `Your submitted RSVP is saved in this browser until ${expiry}. Edit the form and submit again to update it.`
      : savedResponse.hasSubmitted
        ? `Your changes to the submitted RSVP are saved on this device until ${expiry}. Submit to update the spreadsheet.`
        : `Your RSVP is being saved in this browser until ${expiry}. You can return on this device to finish it.`;
    submitButton.querySelector('span:first-child').textContent = savedResponse.hasSubmitted ? 'Update my RSVP' : 'Send my RSVP';
  }

  function restoreSavedResponse() {
    if (!savedResponse?.payload) return;
    const data = savedResponse.payload;
    form.elements.fullName.value = data.fullName || '';
    const attending = form.querySelector(`input[name="attending"][value="${data.attending}"]`);
    if (attending) {
      attending.checked = true;
      updateGuestQuestions();
    }
    form.elements.adultCount.value = data.adultCount ?? '';
    form.elements.childCount.value = data.childCount ?? '';
    const food = form.querySelector(`input[name="foodPreference"][value="${data.foodPreference}"]`);
    if (food) food.checked = true;
    const bringGuests = form.querySelector(`input[name="bringingGuest"][value="${data.bringingGuest}"]`);
    if (bringGuests) {
      bringGuests.disabled = false;
      bringGuests.checked = true;
      updateGuestDetails();
    }
    if (data.bringingGuest === 'Yes') {
      guestList.replaceChildren();
      const guests = data.guests?.length ? data.guests : [{}];
      guests.forEach((guest, index) => {
        appendGuest();
        const card = guestList.querySelectorAll('.guest-card')[index];
        if (!card) return;
        card.querySelector('[data-field="guestName"]').value = guest.guestName || '';
        const ageChoice = card.querySelector(`[data-field="above12"][value="${guest.above12}"]`);
        if (ageChoice) ageChoice.checked = true;
        updateGuestChildAge(card);
        const childAgeChoice = card.querySelector(`[data-field="age4to11"][value="${guest.age4to11}"]`);
        if (childAgeChoice) childAgeChoice.checked = true;
      });
      guestsSection.hidden = false;
    }
    updateSavedStatus();
  }

  async function confirmSavedOnServer(responseId) {
    return new Promise((resolve, reject) => {
      const callbackName = `__niramStatus_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      const script = document.createElement('script');
      let timeoutId;
      const cleanup = () => {
        clearTimeout(timeoutId);
        script.remove();
        delete window[callbackName];
      };
      window[callbackName] = (result) => {
        cleanup();
        resolve(Boolean(result?.ok && result?.found));
      };
      script.onerror = () => {
        cleanup();
        reject(new Error('Could not verify RSVP with the spreadsheet.'));
      };
      const checkUrl = new URL(settings.GOOGLE_APPS_SCRIPT_URL);
      checkUrl.searchParams.set('action', 'status');
      checkUrl.searchParams.set('responseId', responseId);
      checkUrl.searchParams.set('callback', callbackName);
      checkUrl.searchParams.set('_', String(Date.now()));
      script.src = checkUrl.href;
      timeoutId = setTimeout(() => {
        cleanup();
        reject(new Error('Timed out checking the RSVP status.'));
      }, 12000);
      document.head.append(script);
    });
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
    ['above12', 'age4to11'].forEach((field) => {
      card.querySelectorAll(`[data-field="${field}"]`).forEach((input) => { input.name = `guest-${field}-${number}`; });
    });
    card.querySelector('.remove-guest').addEventListener('click', () => {
      card.remove();
      renumberGuests();
      saveResponseLocally(capturePayload(), false);
    });
    updateGuestChildAge(card);
    guestList.append(fragment);
    guestsSection.hidden = false;
    clearMessage();
  }

  function updateGuestChildAge(card) {
    const above12 = card.querySelector('[data-field="above12"]:checked')?.value || '';
    const childAgeField = card.querySelector('[data-conditional-age]');
    const childAgeInputs = childAgeField.querySelectorAll('[data-field="age4to11"]');
    const showChildQuestion = above12 === 'No';
    childAgeField.hidden = !showChildQuestion;
    childAgeInputs.forEach((input) => { input.required = showChildQuestion; });
    if (!showChildQuestion) {
      childAgeInputs.forEach((input) => { input.checked = false; });
      childAgeField.classList.remove('invalid');
      childAgeField.querySelector('.field-error').textContent = '';
    }
  }

  function renumberGuests() {
    [...guestList.querySelectorAll('.guest-card')].forEach((card, index) => {
      card.querySelector('.guest-count').textContent = `Guest ${index + 1}`;
      ['above12', 'age4to11'].forEach((field) => {
        card.querySelectorAll(`[data-field="${field}"]`).forEach((input) => { input.name = `guest-${field}-${index + 1}`; });
      });
    });
    guestsSection.hidden = selectedValue('bringingGuest') !== 'Yes';
  }

  function updateGuestQuestions() {
    const attending = selectedValue('attending');
    foodField.classList.remove('invalid');
    foodField.querySelector('.field-error').textContent = '';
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
  document.getElementById('add-guest').addEventListener('click', () => {
    appendGuest();
    saveResponseLocally(capturePayload(), false);
  });
  form.addEventListener('input', (event) => {
    event.target.closest('.field')?.classList.remove('invalid');
    const error = event.target.closest('.field')?.querySelector('.field-error');
    if (error) error.textContent = '';
    clearMessage();
    saveResponseLocally(capturePayload(), false);
  });
  form.addEventListener('change', (event) => {
    const container = event.target.closest('.field, .guest-age-field, .food-field');
    container?.classList.remove('invalid');
    const fieldError = container?.querySelector('.field-error');
    if (fieldError) fieldError.textContent = '';
    const guestCard = event.target.closest('.guest-card');
    if (guestCard && event.target.matches('[data-field="above12"], [data-field="age4to11"]')) {
      if (event.target.matches('[data-field="above12"]')) updateGuestChildAge(guestCard);
      const ageFields = [...guestCard.querySelectorAll('.guest-age-field')];
      ageFields.forEach((field) => {
        field.classList.remove('invalid');
        field.querySelector('.field-error').textContent = '';
      });
    }
    const groupName = event.target.name;
    if (groupName === 'attending') document.querySelector('[data-error="attending"]').textContent = '';
    if (groupName === 'bringingGuest') document.querySelector('[data-error="bringingGuest"]').textContent = '';
    clearMessage();
    saveResponseLocally(capturePayload(), false);
  });

  function validateForm() {
    form.querySelectorAll('.field.invalid, .guest-age-field.invalid').forEach((field) => field.classList.remove('invalid'));
    form.querySelectorAll('[data-error]').forEach((node) => { node.textContent = ''; });
    const attending = selectedValue('attending');
    let invalidInput = null;
    [...form.querySelectorAll('.field input:required, .field select:required, .guest-age-field input:required')].forEach((input) => {
      if (input.closest('[hidden]')) return;
      if (!input.checkValidity()) {
        const container = input.closest('.field, .guest-age-field');
        container?.classList.add('invalid');
        if (!invalidInput) invalidInput = input;
        const error = container?.querySelector('.field-error');
        if (error) error.textContent = input.validity.typeMismatch ? 'Enter a valid email address.' : 'Please complete this field.';
      }
    });
    let guestAgesValid = true;
    if (selectedValue('bringingGuest') === 'Yes') {
      guestList.querySelectorAll('.guest-card').forEach((card) => {
        const above12 = card.querySelector('[data-field="above12"]:checked')?.value || '';
        const age4to11 = card.querySelector('[data-field="age4to11"]:checked')?.value || '';
        const childAgeField = card.querySelector('[data-conditional-age]');
        if (above12 === 'No' && !age4to11) {
          childAgeField.classList.add('invalid');
          childAgeField.querySelector('.field-error').textContent = 'Please answer whether the guest is between 4–11 years old.';
          guestAgesValid = false;
        }
        if (!above12 && !invalidInput) invalidInput = card.querySelector('[data-field="above12"]');
        else if (above12 === 'No' && !age4to11 && !invalidInput) invalidInput = childAgeField.querySelector('[data-field="age4to11"]');
      });
    }
    if (!attending) document.querySelector('[data-error="attending"]').textContent = 'Please choose whether you’ll be attending.';
    const foodValid = attending !== 'Yes' || Boolean(selectedValue('foodPreference'));
    foodField.classList.toggle('invalid', !foodValid);
    if (!foodValid) foodField.querySelector('.field-error').textContent = 'Please choose your main food preference.';
    if (!selectedValue('bringingGuest')) document.querySelector('[data-error="bringingGuest"]').textContent = 'Please choose yes or no.';
    const valid = form.elements.fullName.checkValidity()
      && form.elements.adultCount.checkValidity()
      && form.elements.childCount.checkValidity()
      && Boolean(attending)
      && foodValid
      && Boolean(selectedValue('bringingGuest'))
      && (selectedValue('bringingGuest') !== 'Yes' || (guestList.children.length > 0 && [...guestList.querySelectorAll('input:required, select:required')].every((input) => input.checkValidity()) && guestAgesValid));
    if (!valid && invalidInput) invalidInput.focus({ preventScroll: false });
    else if (!attending) form.querySelector('input[name="attending"]')?.focus();
    else if (!foodValid) form.querySelector('input[name="foodPreference"]')?.focus();
    else if (!selectedValue('bringingGuest')) form.querySelector('input[name="bringingGuest"]')?.focus();
    return valid;
  }

  function guestData() {
    if (selectedValue('bringingGuest') !== 'Yes') return [];
    return [...guestList.querySelectorAll('.guest-card')].map((card) => ({
      guestName: card.querySelector('[data-field="guestName"]').value.trim(),
      above12: card.querySelector('[data-field="above12"]:checked')?.value || '',
      age4to11: card.querySelector('[data-field="age4to11"]:checked')?.value || '',
      inviterName: form.elements.fullName.value.trim(),
    }));
  }

  submissionLoader.addEventListener('cancel', (event) => event.preventDefault());

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    clearMessage();
    if (!validateForm()) {
      showMessage('Please check the highlighted fields and complete your RSVP.');
      return;
    }
    if (!settings.GOOGLE_APPS_SCRIPT_URL || !/^https:\/\/script\.google\.com\/macros\/s\//.test(settings.GOOGLE_APPS_SCRIPT_URL)) {
      showMessage('The RSVP is ready, but the Google Sheets connection has not been configured yet. Please contact the organizer.');
      return;
    }

    const payload = { ...capturePayload(), submittedAt: new Date().toISOString() };
    const response = saveResponseLocally(payload, false);
    payload.responseId = response.responseId;
    submitButton.disabled = true;
    submitButton.querySelector('span:first-child').textContent = 'Sending…';
    isSubmitting = true;
    try {
      submissionStatus.textContent = 'Sending your response...';
      form.setAttribute('aria-busy', 'true');
      document.body.classList.add('is-submitting');
      submissionLoader.showModal();
      const body = new URLSearchParams({ payload: JSON.stringify(payload) });
      await fetch(settings.GOOGLE_APPS_SCRIPT_URL, { method: 'POST', mode: 'no-cors', body });
      submissionStatus.textContent = 'Confirming your RSVP with the organizer...';
      const confirmed = await confirmSavedOnServer(response.responseId);
      if (!confirmed) throw new Error('The RSVP was not confirmed in Google Sheets.');
      saveResponseLocally(payload, true);
      form.hidden = true;
      successPanel.hidden = false;
      successPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (error) {
      showMessage('We couldn’t confirm this RSVP in Google Sheets. Your answers are saved in this browser. Please check the connection or ask the organizer before retrying.');
    } finally {
      submissionLoader.close();
      document.body.classList.remove('is-submitting');
      form.removeAttribute('aria-busy');
      isSubmitting = false;
      submitButton.disabled = false;
      updateSavedStatus();
      const focusTarget = form.hidden ? document.getElementById('edit-response') : submitButton;
      focusTarget.focus({ preventScroll: true });
    }
  });

  document.getElementById('edit-response').addEventListener('click', () => {
    successPanel.hidden = true;
    form.hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  document.getElementById('clear-saved-response').addEventListener('click', () => {
    try { localStorage.removeItem(storageKey); } catch (_) { /* Storage may be blocked. */ }
    savedResponse = null;
    guestList.replaceChildren();
    guestsSection.hidden = true;
    form.reset();
    attendanceDetails.classList.remove('not-attending');
    form.querySelectorAll('input, select').forEach((input) => {
      input.disabled = false;
      input.readOnly = false;
    });
    form.querySelectorAll('.field.invalid, .food-field.invalid').forEach((field) => field.classList.remove('invalid'));
    form.querySelectorAll('.field-error, [data-error]').forEach((error) => { error.textContent = ''; });
    updateSavedStatus();
    clearMessage();
  });

  restoreSavedResponse();
})();
