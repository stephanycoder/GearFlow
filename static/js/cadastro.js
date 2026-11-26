
const form = document.getElementById("registerForm");
const message = document.getElementById("message");
const accountInfo = document.getElementById("accountInfo");

document.querySelectorAll('input[name="role"]').forEach(input => {

    input.addEventListener("change", function () {

        accountInfo.textContent = this.value === "vendedor"
            ? "Seu cadastro precisará ser aprovado pelo administrador."
            : "Crie sua conta para realizar compras.";

    });

});

form.addEventListener("submit", async function (e) {

    e.preventDefault();

    const role = document.querySelector('input[name="role"]:checked').value;
    const name = document.getElementById("name").value.trim();
    const cpf = document.getElementById("cpf").value.trim();
    const email = document.getElementById("email").value.trim();
    const phone = document.getElementById("phone").value.trim();
    const password = document.getElementById("password").value;
    const confirmPassword = document.getElementById("confirmPassword").value;

    message.textContent = "";

    if (password !== confirmPassword) {
        message.textContent = "As senhas não são iguais.";
        return;
    }

    if (password.length < 6) {
        message.textContent = "A senha deve ter pelo menos 6 caracteres.";
        return;
    }

    try {

        const response = await fetch("/api/register", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                role,
                name,
                cpf,
                email,
                phone,
                password
            })

        });

        const data = await response.json();

        if (!response.ok) {
            message.textContent = data.error || "Erro ao criar conta.";
            return;
        }

        if (role === "vendedor") {

            alert("Cadastro realizado! Aguarde a aprovação do administrador.");

        } else {

            alert("Conta criada com sucesso!");

        }

        window.location.href = "/";

    } catch (error) {

        message.textContent = "Não foi possível realizar o cadastro.";

    }

});
